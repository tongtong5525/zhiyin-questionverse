export type ParsedSseEvent = {
  event: string;
  data: string;
  id?: string;
  retry?: string;
};

export type ParsedSseBatch = {
  events: ParsedSseEvent[];
  comments: string[];
};

/**
 * Incremental SSE parser. It keeps unfinished lines between chunks so an
 * upstream JSON payload split in the middle of a UTF-8 character or line is
 * still parsed exactly once.
 */
export class ServerSentEventParser {
  private lineBuffer = "";
  private dataLines: string[] = [];
  private eventName = "message";
  private eventId: string | undefined;
  private retry: string | undefined;

  push(chunk: string): ParsedSseBatch {
    const events: ParsedSseEvent[] = [];
    const comments: string[] = [];
    this.lineBuffer += chunk;

    while (true) {
      const newlineIndex = this.lineBuffer.indexOf("\n");
      if (newlineIndex < 0) break;

      let line = this.lineBuffer.slice(0, newlineIndex);
      this.lineBuffer = this.lineBuffer.slice(newlineIndex + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);

      if (line === "") {
        const event = this.dispatch();
        if (event) events.push(event);
        continue;
      }

      if (line.startsWith(":")) {
        comments.push(line.slice(1).trimStart());
        continue;
      }

      const separator = line.indexOf(":");
      const field = separator < 0 ? line : line.slice(0, separator);
      let value = separator < 0 ? "" : line.slice(separator + 1);
      if (value.startsWith(" ")) value = value.slice(1);

      if (field === "event") this.eventName = value || "message";
      else if (field === "data") this.dataLines.push(value);
      else if (field === "id") this.eventId = value;
      else if (field === "retry" && /^\d+$/.test(value)) this.retry = value;
    }

    return { events, comments };
  }

  finish(): ParsedSseBatch {
    const events: ParsedSseEvent[] = [];
    const comments: string[] = [];

    if (this.lineBuffer) {
      const line = this.lineBuffer.endsWith("\r")
        ? this.lineBuffer.slice(0, -1)
        : this.lineBuffer;
      if (line.startsWith(":")) comments.push(line.slice(1).trimStart());
      else if (line.startsWith("data:")) {
        let value = line.slice(5);
        if (value.startsWith(" ")) value = value.slice(1);
        this.dataLines.push(value);
      }
      this.lineBuffer = "";
    }

    const event = this.dispatch();
    if (event) events.push(event);
    return { events, comments };
  }

  private dispatch(): ParsedSseEvent | null {
    if (this.dataLines.length === 0) {
      this.resetEvent();
      return null;
    }

    const event: ParsedSseEvent = {
      event: this.eventName,
      data: this.dataLines.join("\n"),
      ...(this.eventId === undefined ? {} : { id: this.eventId }),
      ...(this.retry === undefined ? {} : { retry: this.retry }),
    };
    this.resetEvent();
    return event;
  }

  private resetEvent() {
    this.dataLines = [];
    this.eventName = "message";
    this.eventId = undefined;
    this.retry = undefined;
  }
}

export function encodeSseEvent(event: string, payload: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export function encodeSseComment(comment = "keep-alive") {
  return `: ${comment}\n\n`;
}
