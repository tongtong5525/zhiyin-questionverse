(function (root) {
  'use strict';

  var invalidValues = new Set([
    'undefined',
    'null',
    'nan',
    '[object object]',
  ]);

  function text(value, fallback) {
    var normalized =
      value === null || value === undefined ? '' : String(value).trim();
    if (
      !normalized ||
      invalidValues.has(normalized.toLocaleLowerCase('en-US'))
    ) {
      return fallback === undefined ? '未提供' : fallback;
    }
    return normalized;
  }

  function html(value, fallback) {
    return text(value, fallback)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function list(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map(function (item) {
        return text(item, '');
      })
      .filter(Boolean);
  }

  function label(index) {
    var number = Number(index);
    return Number.isFinite(number) && number >= 0
      ? String(Math.floor(number) + 1).padStart(2, '0')
      : '--';
  }

  root.ZYSafe = {
    text: text,
    html: html,
    list: list,
    label: label,
  };
})(globalThis);
