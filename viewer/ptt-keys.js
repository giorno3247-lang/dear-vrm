// Push-to-talk key definitions shared by the settings window (capture /
// display) and the main process (global hook). Keys are stored as
// KeyboardEvent.code strings, e.g. ['ControlRight'] or ['AltLeft', 'KeyV'].
// The map value is the matching uiohook-napi UiohookKey property name.
(function (root) {
  const CODE_TO_UIOHOOK = {
    Escape: 'Escape',
    Backquote: 'Backquote',
    Minus: 'Minus',
    Equal: 'Equal',
    Backspace: 'Backspace',
    Tab: 'Tab',
    BracketLeft: 'BracketLeft',
    BracketRight: 'BracketRight',
    Backslash: 'Backslash',
    CapsLock: 'CapsLock',
    Semicolon: 'Semicolon',
    Quote: 'Quote',
    Enter: 'Enter',
    ShiftLeft: 'Shift',
    Comma: 'Comma',
    Period: 'Period',
    Slash: 'Slash',
    ShiftRight: 'ShiftRight',
    ControlLeft: 'Ctrl',
    MetaLeft: 'Meta',
    AltLeft: 'Alt',
    Space: 'Space',
    AltRight: 'AltRight',
    MetaRight: 'MetaRight',
    ControlRight: 'CtrlRight',
    Insert: 'Insert',
    Delete: 'Delete',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'ArrowUp',
    ArrowDown: 'ArrowDown',
    ArrowLeft: 'ArrowLeft',
    ArrowRight: 'ArrowRight',
    NumLock: 'NumLock',
    ScrollLock: 'ScrollLock',
    PrintScreen: 'PrintScreen',
    NumpadDivide: 'NumpadDivide',
    NumpadMultiply: 'NumpadMultiply',
    NumpadSubtract: 'NumpadSubtract',
    NumpadAdd: 'NumpadAdd',
    NumpadEnter: 'NumpadEnter',
    NumpadDecimal: 'NumpadDecimal',
  };
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    CODE_TO_UIOHOOK['Key' + letter] = letter;
  }
  for (let i = 0; i <= 9; i++) {
    CODE_TO_UIOHOOK['Digit' + i] = String(i);
    CODE_TO_UIOHOOK['Numpad' + i] = 'Numpad' + i;
  }
  for (let i = 1; i <= 24; i++) {
    CODE_TO_UIOHOOK['F' + i] = 'F' + i;
  }

  // Settings written before key capture existed: a single right modifier.
  const LEGACY_PTT_KEYS = {
    ctrlRight: ['ControlRight'],
    altRight: ['AltRight'],
    shiftRight: ['ShiftRight'],
  };

  const MAX_KEYS = 4;

  function normalizePttKeys(value, legacyValue) {
    let keys = [];
    if (Array.isArray(value)) {
      keys = value.filter((code) => typeof code === 'string'
        && Object.prototype.hasOwnProperty.call(CODE_TO_UIOHOOK, code));
      keys = [...new Set(keys)].slice(0, MAX_KEYS);
    }
    if (!keys.length && LEGACY_PTT_KEYS[legacyValue]) {
      keys = [...LEGACY_PTT_KEYS[legacyValue]];
    }
    if (!keys.length) keys = ['ControlRight'];
    return keys;
  }

  const LABELS = {
    ControlLeft: '左Ctrl',
    ControlRight: '右Ctrl',
    AltLeft: '左Alt',
    AltRight: '右Alt',
    ShiftLeft: '左Shift',
    ShiftRight: '右Shift',
    MetaLeft: '左Windows',
    MetaRight: '右Windows',
    Space: 'Space',
    Escape: 'Esc',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    NumpadDivide: 'テンキー /',
    NumpadMultiply: 'テンキー *',
    NumpadSubtract: 'テンキー -',
    NumpadAdd: 'テンキー +',
    NumpadEnter: 'テンキー Enter',
    NumpadDecimal: 'テンキー .',
  };

  function labelForCode(code) {
    if (LABELS[code]) return LABELS[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^Numpad[0-9]$/.test(code)) return 'テンキー ' + code.slice(6);
    return code;
  }

  function labelForKeys(keys) {
    return normalizePttKeys(keys).map(labelForCode).join(' + ');
  }

  const api = {
    CODE_TO_UIOHOOK,
    LEGACY_PTT_KEYS,
    MAX_KEYS,
    normalizePttKeys,
    labelForCode,
    labelForKeys,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PttKeys = api;
})(typeof window !== 'undefined' ? window : globalThis);
