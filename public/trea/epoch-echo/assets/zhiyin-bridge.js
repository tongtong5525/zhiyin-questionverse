(function () {
  "use strict";

  var identity = window.ZYIdentity;
  var payload = null;
  try {
    if (window.name && window.name.charAt(0) === "{") {
      var candidate = JSON.parse(window.name);
      if (candidate && candidate.__zhiyinTrae) payload = candidate;
    }
  } catch {
    payload = null;
  }

  window.ZYTraeData = payload;

  function guardInteractiveCameraTargets() {
    document
      .querySelectorAll(
        "#world .rnode, #world .device, #world #centerpiece, " +
          "#world .item, #world .cat, #world .clue, " +
          "#world #pNext, #world #pPrev, #world button, " +
          "#world a, #world [role='button']",
      )
      .forEach(function (element) {
        element.setAttribute("data-nocam", "");
      });
  }

  guardInteractiveCameraTargets();

  function isEmbedded() {
    return new URLSearchParams(window.location.search).get("embed") === "1";
  }

  function queryValue() {
    if (payload && payload.question) {
      return identity.normalizeQuestion(payload.question);
    }
    return identity.normalizeQuestion(
      new URLSearchParams(window.location.search).get("q"),
    );
  }

  function questionIdValue() {
    var value = new URLSearchParams(window.location.search).get("questionId");
    return identity.isQuestionId(value) ? value.trim().toLowerCase() : "";
  }

  function preserveQuestion(href) {
    if (!href || href.charAt(0) === "#") return href;
    var url = new URL(href, window.location.href);
    var question = queryValue();
    var questionId = questionIdValue();
    if (question) url.searchParams.set("q", question);
    if (questionId) url.searchParams.set("questionId", questionId);
    if (isEmbedded()) url.searchParams.set("embed", "1");
    return url.pathname + url.search + url.hash;
  }

  function sendToParent(message) {
    try {
      window.parent.postMessage(message, window.location.origin);
    } catch {
      /* The standalone page remains usable when no parent bridge is present. */
    }
  }

  function setPanel(open) {
    document.documentElement.classList.toggle("trae-panel-open", open);
    var button = document.querySelector(".trae-mobile-detail");
    if (button) {
      button.setAttribute("aria-expanded", open ? "true" : "false");
      button.textContent = open ? "收起详情" : "查看详情";
    }
  }

  function openPanel() {
    if (window.matchMedia("(max-width: 760px)").matches) setPanel(true);
  }

  function initMobileDetail() {
    if (document.querySelector(".trae-mobile-detail")) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "ghost-btn trae-mobile-detail";
    button.setAttribute("aria-expanded", "false");
    button.textContent = "查看详情";
    button.hidden = true;
    button.addEventListener("click", function () {
      setPanel(!document.documentElement.classList.contains("trae-panel-open"));
    });
    document.body.appendChild(button);
  }

  function initQuestionContext() {
    var question = queryValue();
    if (!question || document.querySelector(".trae-live-question")) return;
    var host = document.querySelector(".stage-title");
    if (!host) return;
    var line = document.createElement("div");
    line.className = "trae-live-question";
    line.textContent = question;
    line.style.margin = "10px 0 0";
    line.style.maxWidth = "420px";
    line.style.color = "rgba(247, 232, 200, 0.78)";
    line.style.fontFamily = "var(--serif)";
    line.style.fontSize = "14px";
    line.style.lineHeight = "1.7";
    line.style.letterSpacing = "0.08em";
    var heading = host.querySelector("h1");
    if (heading) heading.insertAdjacentElement("afterend", line);
    else host.appendChild(line);
  }

  function initRouteLinks() {
    if (!payload || !payload.links) return;
    var question = queryValue();
    var links = payload.links;
    document.querySelectorAll("[data-trae-link]").forEach(function (anchor) {
      var key = anchor.getAttribute("data-trae-link");
      if (links[key]) anchor.href = preserveQuestion(links[key]);
    });

    var navList = document.querySelector(".nav-list");
    if (navList && !navList.querySelector(".trae-route-time-machine")) {
      var overview = document.createElement("a");
      overview.className = "nav-item trae-route-time-machine";
      overview.href = preserveQuestion(
        links.timeMachine || "/question/postgrad-or-job/time-machine",
      );
      overview.innerHTML =
        '<span class="num">←</span><span><b>返回时光机</b><i>回到“' +
        (question || "当前问题") +
        "”的时间入口。</i></span>";
      navList.appendChild(overview);

      var next = document.createElement("a");
      next.className = "nav-item trae-route-exit";
      next.href = preserveQuestion(
        links.factors || "/question/postgrad-or-job/factors",
      );
      next.innerHTML =
        '<span class="num">05</span><span><b>继续 · 成因探索</b><i>带着当前时间节点的来源继续追问影响因素。</i></span>';
      navList.appendChild(next);

    }
  }

  function initSceneLinks() {
    document.querySelectorAll('a[href$=".html"], a[href*=".html?"]').forEach(function (anchor) {
      anchor.href = preserveQuestion(anchor.getAttribute("href"));
    });

    var scene = Number(
      document.documentElement.getAttribute("data-trae-scene"),
    );
    var previousScenes = {
      2: ["scene-1-time-v2.html", "上一场景 · 时空现场"],
      3: ["scene-2-voices-v2.html", "上一场景 · 众声回响"],
      4: ["scene-3-archive-v2.html", "上一场景 · 时光档案"],
    };
    var previous = previousScenes[scene];
    var cta = document.querySelector(".next-cta");
    if (!previous || !cta || cta.querySelector(".pill-prev")) return;

    var link = document.createElement("a");
    link.className = "pill-next pill-prev";
    link.href = preserveQuestion(previous[0]);
    link.innerHTML =
      '<span class="arrow"><svg viewBox="0 0 24 24"><path d="M19 12H6M12 5l-7 7 7 7"/></svg></span>' +
      previous[1];
    cta.insertBefore(link, cta.firstChild);
  }

  function initNodeBridge() {
    document.addEventListener(
      "click",
      function (event) {
        var trigger = event.target.closest(
          ".rnode, .device, #centerpiece, .item, .cat, .clue, #pNext, #pPrev",
        );
        if (!trigger) return;
        requestAnimationFrame(openPanel);

        var runtime = window.ZYTraeData;
        var node = trigger.closest(".rnode");
        if (runtime && node) {
          var nodes = Array.prototype.slice.call(
            document.querySelectorAll(".rnode"),
          );
          var index = nodes.indexOf(node);
          var item = runtime.scene1 && runtime.scene1.nodes[index];
          sendToParent({
            type: "zhiyin:trae-node",
            index: index,
            sourceId: item && item.id,
          });
        }
      },
      true,
    );
  }

  function initMobileSpatialLayout() {
    var detailButton = document.querySelector(".trae-mobile-detail");
    var mobile = window.matchMedia("(max-width: 760px)").matches;
    if (detailButton) detailButton.hidden = !mobile;
    if (!mobile) {
      setPanel(false);
      return;
    }
    if (document.documentElement.getAttribute("data-trae-scene") !== "4") {
      return;
    }
    document.querySelectorAll(".branch").forEach(function (branch, index) {
      branch.style.left = index % 2 === 0 ? "14px" : "calc(50% + 6px)";
      branch.style.top = index < 2 ? "35%" : "67%";
      branch.style.width = "calc(50vw - 20px)";
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    guardInteractiveCameraTargets();
    if (isEmbedded()) document.documentElement.classList.add("trae-embedded");
    initMobileDetail();
    initQuestionContext();
    initRouteLinks();
    initSceneLinks();
    initNodeBridge();
    initMobileSpatialLayout();
    window.addEventListener("resize", initMobileSpatialLayout);
    sendToParent({
      type: "zhiyin:trae-ready",
      scene: document.documentElement.getAttribute("data-trae-scene"),
    });
  });

  window.addEventListener("message", function (event) {
    if (event.origin !== window.location.origin) return;
    if (!event.data || event.data.type !== "zhiyin:trae-data") return;
    window.ZYTraeData = event.data.payload;
    window.dispatchEvent(
      new CustomEvent("zhiyin:trae-update", {
        detail: event.data.payload,
      }),
    );
    guardInteractiveCameraTargets();
    initQuestionContext();
    initRouteLinks();
    initSceneLinks();
    initMobileSpatialLayout();
  });

  window.ZYTrae = {
    data: payload,
    openPanel: openPanel,
    closePanel: function () {
      setPanel(false);
    },
  };
})();
