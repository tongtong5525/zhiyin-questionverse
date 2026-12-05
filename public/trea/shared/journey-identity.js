(function (root) {
  'use strict';

  var trailingPunctuation = /[\s，,、；;：:.。!?！？…·]+$/gu;
  var uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  function normalizeQuestion(value) {
    var normalized = String(value == null ? '' : value)
      .normalize('NFKC')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return normalized.replace(trailingPunctuation, '').trim();
  }

  function isQuestionId(value) {
    return typeof value === 'string' && uuidPattern.test(value.trim());
  }

  function identityKey(question, questionId) {
    if (isQuestionId(questionId)) {
      return 'id:' + questionId.trim().toLowerCase();
    }
    return 'q:' + normalizeQuestion(question).toLocaleLowerCase('zh-CN');
  }

  function scopedKey(prefix, question, questionId) {
    return prefix + ':' + identityKey(question, questionId);
  }

  root.ZYIdentity = {
    normalizeQuestion: normalizeQuestion,
    isQuestionId: isQuestionId,
    identityKey: identityKey,
    scopedKey: scopedKey,
  };
})(globalThis);
