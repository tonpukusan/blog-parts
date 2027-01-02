/**
 * kyu-a8-inarticle.js
 * 旧・スモールフィッシングの記事本文内に、A8.net の広告枠を
 * 段落5個ごと（見出し直前を優先）に最大3枠まで差し込む。
 * 短い記事（本文段落10個未満）には入れない。画像直後・表の中は避ける。
 * 各枠の先頭に PR 表記を付ける。記事末尾の既存ブロックは変更しない。
 *
 * テーマ側の前提:
 *   記事ページに #single-content（本文）と #kyu-product-card があること。
 *   <script src="https://tonpukusan.github.io/blog-parts/kyu-a8-inarticle.js" defer></script>
 *
 * 広告コードの設定（重要）:
 *   下の PROGRAMS の html に、A8.net 管理画面で生成した広告コードを
 *   改変せずそのまま貼る。空文字の案件は表示されない（全て空なら何もしない）。
 *   優先順: HEDGEHOG STUDIO -> ウェイブ -> ナチュラム。
 *   枠が案件数より多い場合は先頭から循環する。
 */
(function () {
  'use strict';

  var PROGRAMS = [
    { key: 'hedgehog-studio', label: 'HEDGEHOG STUDIO', html: '<a href="https://px.a8.net/svt/ejp?a8mat=3BFNHM+9R9ROY+49AW+60WN5" rel="nofollow">
<img border="0" width="468" height="60" alt="" src="https://www22.a8.net/svt/bgt?aid=200604586590&wid=001&eno=01&mid=s00000019868001012000&mc=1"></a>
<img border="0" width="1" height="1" src="https://www11.a8.net/0.gif?a8mat=3BFNHM+9R9ROY+49AW+60WN5" alt=""></img>' },
    { key: 'wave', label: 'ウェイブ 釣具買取', html: '<a href="https://px.a8.net/svt/ejp?a8mat=359403+BZ1UR6+3HPA+60H7L" rel="nofollow">
<img border="0" width="234" height="60" alt="" src="https://www21.a8.net/svt/bgt?aid=190221699724&wid=001&eno=01&mid=s00000016291001010000&mc=1"></a>
<img border="0" width="1" height="1" src="https://www18.a8.net/0.gif?a8mat=359403+BZ1UR6+3HPA+60H7L" alt=""></img>' },
    { key: 'naturum', label: 'ナチュラム', html: '<a href="https://px.a8.net/svt/ejp?a8mat=2TMRE7+4BE5O2+374G+6O1Z5" rel="nofollow">
<img border="0" width="468" height="60" alt="" src="https://www20.a8.net/svt/bgt?aid=170703151261&wid=001&eno=01&mid=s00000014920001120000&mc=1"></a>
<img border="0" width="1" height="1" src="https://www19.a8.net/0.gif?a8mat=2TMRE7+4BE5O2+374G+6O1Z5" alt=""></img>' }
  ];

  var MIN_PARAGRAPHS = 10; // これ未満の記事には入れない
  var EVERY = 5;           // 段落5個ごとに1枠
  var MAX_SLOTS = 3;
  var TAIL_GUARD = 3;      // 最後の枠の後に残す段落数

  /**
   * blocks: [{type:'p'|'h'|'img'|'table'|'other'}, ...]（本文順）
   * 戻り値: 差し込み位置の配列 [{before: blockIndex} | {after: blockIndex}]
   * 見出しが近くにある場合は見出し直前を優先する。
   */
  function choosePositions(blocks) {
    var totalP = 0;
    blocks.forEach(function (b) { if (b.type === 'p') totalP++; });
    if (totalP < MIN_PARAGRAPHS) return [];

    var positions = [];
    var pSinceSlot = 0;
    var pSeen = 0;
    for (var i = 0; i < blocks.length && positions.length < MAX_SLOTS; i++) {
      var b = blocks[i];
      if (b.type !== 'p') continue;
      pSeen++;
      pSinceSlot++;
      if (pSinceSlot < EVERY) continue;
      if (totalP - pSeen < TAIL_GUARD) break;

      // 近く（次の2ブロック以内）に見出しがあれば、その直前に入れる。
      // ただし見出しの直前ブロックが画像・表の場合は避ける。
      var placed = false;
      for (var j = i + 1; j <= Math.min(i + 2, blocks.length - 1); j++) {
        if (blocks[j].type === 'h') {
          var prev = blocks[j - 1];
          if (prev.type !== 'img' && prev.type !== 'table') {
            positions.push({ before: j });
            placed = true;
          }
          break;
        }
        if (blocks[j].type === 'p') break;
      }
      if (!placed) {
        // 段落の直後に入れる（段落自体は画像・表ではない）
        positions.push({ after: i });
      }
      pSinceSlot = 0;
    }
    return positions;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { choosePositions: choosePositions, PROGRAMS: PROGRAMS };
    return;
  }

  function activePrograms() {
    return PROGRAMS.filter(function (p) { return p.html && p.html.trim(); });
  }

  function ensureStyle() {
    if (document.getElementById('kyu-a8-inarticle-style')) return;
    var s = document.createElement('style');
    s.id = 'kyu-a8-inarticle-style';
    s.textContent =
      '.kyu-a8-slot{margin:1.2em 0;padding:.6em .8em;border:1px solid #ddd;' +
      'border-radius:8px;text-align:center;background:#fafafa}' +
      '.kyu-a8-slot .kyu-a8-pr{display:block;text-align:left;font-size:11px;' +
      'color:#888;margin-bottom:.4em}' +
      '.kyu-a8-slot img{max-width:100%;height:auto}';
    document.head.appendChild(s);
  }

  function run() {
    var programs = activePrograms();
    if (!programs.length) return; // 広告コード未設定なら何もしない
    var root = document.getElementById('single-content');
    var gate = document.getElementById('kyu-product-card'); // 記事ページのみ存在
    if (!root || !gate) return;
    if (root.querySelector('.kyu-a8-slot')) return; // 二重実行防止

    // 本文ブロックを収集（商品カード以降の記事末尾ブロックは対象外）
    var els = root.querySelectorAll('p, h2, h3, img, table');
    var blocks = [];
    var nodes = [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (gate.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) break;
      if (el.closest('#kyu-product-card, .miturin-recent, .promo-card')) continue;
      var tag = el.tagName.toLowerCase();
      var type = tag === 'p' ? 'p' : (tag === 'h2' || tag === 'h3') ? 'h'
        : tag === 'img' ? 'img' : 'table';
      if (type === 'p' && !el.textContent.trim()) continue;
      // 画像だけの段落は画像ブロックとして扱い、その直後を避ける
      if (type === 'p' && el.querySelector('img') && !el.textContent.trim()) type = 'img';
      blocks.push({ type: type });
      nodes.push(el);
    }

    var positions = choosePositions(blocks);
    if (!positions.length) return;
    ensureStyle();

    // 後ろから挿入して位置ずれを防ぐ
    for (var k = positions.length - 1; k >= 0; k--) {
      var pos = positions[k];
      var program = programs[k % programs.length];
      var slot = document.createElement('div');
      slot.className = 'kyu-a8-slot';
      slot.setAttribute('data-a8-program', program.key);
      var pr = document.createElement('span');
      pr.className = 'kyu-a8-pr';
      pr.textContent = 'PR';
      slot.appendChild(pr);
      var holder = document.createElement('div');
      holder.innerHTML = program.html; // A8生成コードを改変せずそのまま入れる
      slot.appendChild(holder);

      if (typeof pos.before === 'number') {
        var target = nodes[pos.before];
        target.parentNode.insertBefore(slot, target);
      } else {
        var after = nodes[pos.after];
        after.parentNode.insertBefore(slot, after.nextSibling);
      }
      // innerHTML で入れた script は実行されないため、複製して実行させる
      var scripts = holder.querySelectorAll('script');
      scripts.forEach(function (old) {
        var fresh = document.createElement('script');
        for (var a = 0; a < old.attributes.length; a++) {
          fresh.setAttribute(old.attributes[a].name, old.attributes[a].value);
        }
        fresh.textContent = old.textContent;
        old.parentNode.replaceChild(fresh, old);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
})();
