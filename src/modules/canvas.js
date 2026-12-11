// ---------- Texto, Checklist e Geometria ----------
function getFS(o) { return Math.max(1, Number(o && o.fs) || 20); }
function getMaxObjFS(o) {
  let m = getFS(o);
  if (o && Array.isArray(o.runs)) {
    for (const r of o.runs) if (r && r.fs && r.fs > m) m = r.fs;
  }
  return m;
}
function getLH(o) { return Math.round(getFS(o) * 1.38); }
function fontStr(o, customFs = null) {
  const fs = customFs || getFS(o);
  return `${o.italic ? 'italic ' : ''}${o.bold ? '700 ' : ''}${fs}px ${getFontCss(o && o.ff)}`;
}
function runsCacheKey(runs) {
  return (Array.isArray(runs) && runs.length) ? JSON.stringify(runs) : '';
}

function parseTaskLine(line) {
  const m = line.match(/^(\s*(?:[-*]\s*)?)\[( |x|X)\]\s?(.*)$/);
  if (!m) return null;
  return { prefix: m[1], done: m[2].toLowerCase() === 'x', rest: m[3] };
}

function wrap(c, text, maxW) {
  const out = [];
  (text || '').split('\n').forEach((p, lineIdx) => {
    const task = parseTaskLine(p);
    const content = task ? task.rest : p;
    const availW = task ? Math.max(30, maxW - getFS({ fs: parseInt(c.font, 10) || 18 }) * 1.35) : maxW;
    let line = '', first = true;
    content.split(' ').forEach(w => {
      const t = line ? line + ' ' + w : w;
      if (c.measureText(t).width > availW && line) {
        out.push({ text: line, lineIdx, task: first ? task : null, indent: !!task });
        line = w; first = false;
      } else line = t;
      while (c.measureText(line).width > availW && line.length > 1) {
        let cut = 1;
        while (cut < line.length && c.measureText(line.slice(0, cut + 1)).width <= availW) cut++;
        out.push({ text: line.slice(0, cut), lineIdx, task: first ? task : null, indent: !!task });
        line = line.slice(cut); first = false;
      }
    });
    out.push({ text: line, lineIdx, task: first ? task : null, indent: !!task });
  });
  return out;
}

function layoutRichLines(c, text, runs, baseStyle, maxW, allowTasks = true) {
  const raw = String(text || '');
  const baseFs = Math.max(1, Number(baseStyle && baseStyle.fs) || 20);
  const baseFf = (baseStyle && baseStyle.ff) || 'sans';
  const baseBold = !!(baseStyle && baseStyle.bold);
  const baseItalic = !!(baseStyle && baseStyle.italic);
  const baseUnderline = !!(baseStyle && baseStyle.underline);
  const baseColor = (baseStyle && baseStyle.color) || '#ffffff';
  const baseLh = Math.max(1, Math.round(baseFs * 1.38));
  const baseFont = `${baseItalic ? 'italic ' : ''}${baseBold ? '700 ' : ''}${baseFs}px ${getFontCss(baseFf)}`;
  const normRuns = normalizeRuns(runs, raw.length);

  c.save();
  if (!normRuns) {
    c.font = baseFont;
    const lines = [];
    let curY = 0, maxLineW = 0;
    raw.split('\n').forEach((p, lineIdx) => {
      const task = allowTasks ? parseTaskLine(p) : null;
      const content = task ? task.rest : p;
      const indentPx = task ? baseFs * 1.35 : 0;
      const availW = task ? Math.max(24, maxW - indentPx) : Math.max(24, maxW);
      let line = '', first = true;
      const pushSimple = txt => {
        const w = txt ? c.measureText(txt).width : 0;
        if (w + indentPx > maxLineW) maxLineW = w + indentPx;
        lines.push({
          text: txt,
          lineIdx,
          task: first ? task : null,
          indent: !!task,
          indentPx,
          y: curY,
          lh: baseLh,
          maxFs: baseFs,
          width: w,
          segs: txt ? [{ text: txt, fs: baseFs, font: baseFont, color: baseColor, underline: baseUnderline, w }] : []
        });
        curY += baseLh;
      };
      content.split(' ').forEach(w => {
        const t = line ? line + ' ' + w : w;
        if (c.measureText(t).width > availW && line) {
          pushSimple(line);
          line = w; first = false;
        } else line = t;
        while (c.measureText(line).width > availW && line.length > 1) {
          let cut = 1;
          while (cut < line.length && c.measureText(line.slice(0, cut + 1)).width <= availW) cut++;
          pushSimple(line.slice(0, cut));
          line = line.slice(cut); first = false;
        }
      });
      pushSimple(line);
    });
    c.restore();
    return { lines, totalH: curY || baseLh, maxLineW };
  }

  const fullSegs = buildFullSegments(raw, normRuns).map(sg => {
    const fs = sg.fs || baseFs;
    const ff = sg.ff || baseFf;
    const bold = sg.b !== undefined ? sg.b : baseBold;
    const italic = sg.i !== undefined ? sg.i : baseItalic;
    const underline = sg.u !== undefined ? sg.u : baseUnderline;
    const color = sg.c || baseColor;
    const font = `${italic ? 'italic ' : ''}${bold ? '700 ' : ''}${fs}px ${getFontCss(ff)}`;
    return { ...sg, fs, ff, bold, italic, underline, color, font };
  });

  const slicePieces = (s0, e0) => {
    const pcs = [];
    for (const sg of fullSegs) {
      if (sg.e <= s0 || sg.s >= e0) continue;
      const a = Math.max(s0, sg.s), b = Math.min(e0, sg.e);
      if (b > a) {
        const txt = raw.slice(a, b);
        c.font = sg.font;
        pcs.push({ text: txt, fs: sg.fs, font: sg.font, color: sg.color, underline: sg.underline, w: c.measureText(txt).width });
      }
    }
    return pcs;
  };

  const mergeLineSegs = arr => {
    const out = [];
    for (const p of arr) {
      if (!p.text) continue;
      const prev = out[out.length - 1];
      if (prev && prev.font === p.font && prev.color === p.color && prev.underline === p.underline && prev.fs === p.fs) {
        prev.text += p.text;
        c.font = prev.font;
        prev.w = c.measureText(prev.text).width;
      } else {
        out.push({ ...p });
      }
    }
    return out;
  };

  const lines = [];
  let curY = 0, maxLineW = 0, pStart = 0;
  raw.split('\n').forEach((p, lineIdx) => {
    const task = allowTasks ? parseTaskLine(p) : null;
    const content = task ? task.rest : p;
    const cStart = task ? (pStart + p.length - task.rest.length) : pStart;
    const cEnd = cStart + content.length;
    const indentPx = task ? baseFs * 1.35 : 0;
    const availW = task ? Math.max(1, maxW - indentPx) : Math.max(1, maxW);
    let first = true;

    const pushRichLine = segList => {
      const merged = mergeLineSegs(segList);
      let emptyFs = baseFs;
      if (!merged.length) {
        for (const sg of fullSegs) {
          if (sg.s <= cStart && sg.e >= cStart) { emptyFs = sg.fs; break; }
        }
      }
      const maxFs = merged.length ? Math.max(...merged.map(x => x.fs)) : emptyFs;
      const lh = Math.round(maxFs * 1.38);
      const w = merged.reduce((acc, x) => acc + x.w, 0);
      if (w + indentPx > maxLineW) maxLineW = w + indentPx;
      lines.push({
        text: merged.map(x => x.text).join(''),
        lineIdx,
        task: first ? task : null,
        indent: !!task,
        indentPx,
        y: curY,
        lh,
        maxFs,
        width: w,
        segs: merged
      });
      curY += lh;
      first = false;
    };

    if (!content.length) {
      pushRichLine([]);
      pStart += p.length + 1;
      return;
    }

    const pieces = slicePieces(cStart, cEnd);
    // Agrupa em tokens alternados de espaço (' ') e palavras (mesmo se a palavra mudar de cor/fonte no meio)
    const tokens = [];
    for (const pc of pieces) {
      const parts = pc.text.match(/ +|[^ ]+/g) || [];
      for (const pt of parts) {
        const isSpace = pt[0] === ' ';
        c.font = pc.font;
        const sub = { text: pt, fs: pc.fs, font: pc.font, color: pc.color, underline: pc.underline, w: c.measureText(pt).width };
        const lastTok = tokens[tokens.length - 1];
        if (lastTok && lastTok.isSpace === isSpace) {
          lastTok.parts.push(sub);
          lastTok.w += sub.w;
        } else {
          tokens.push({ isSpace, parts: [sub], w: sub.w });
        }
      }
    }

    let curSegs = [], curW = 0;
    for (const tok of tokens) {
      if (tok.isSpace) {
        if (curSegs.length && curW + tok.w <= availW) {
          curSegs.push(...tok.parts);
          curW += tok.w;
        } else if (curSegs.length && curW + tok.w > availW) {
          pushRichLine(curSegs);
          curSegs = []; curW = 0;
        } else if (!curSegs.length) {
          // Espaços intencionais no início do parágrafo
          if (first && tok.w <= availW) { curSegs.push(...tok.parts); curW += tok.w; }
        }
        continue;
      }

      if (curW + tok.w <= availW) {
        curSegs.push(...tok.parts);
        curW += tok.w;
        continue;
      }

      if (curSegs.length) {
        pushRichLine(curSegs);
        curSegs = []; curW = 0;
      }

      if (tok.w <= availW) {
        curSegs.push(...tok.parts);
        curW = tok.w;
      } else {
        // Palavra maior que availW: quebra caractere por caractere (anti-overflow <= 850px)
        for (const sub of tok.parts) {
          c.font = sub.font;
          for (const ch of sub.text) {
            const cw = c.measureText(ch).width;
            if (curW + cw > availW && curSegs.length) {
              pushRichLine(curSegs);
              curSegs = []; curW = 0;
            }
            curSegs.push({ text: ch, fs: sub.fs, font: sub.font, color: sub.color, underline: sub.underline, w: cw });
            curW += cw;
          }
        }
      }
    }
    pushRichLine(curSegs);
    pStart += p.length + 1;
  });

  c.restore();
  return { lines, totalH: curY || baseLh, maxLineW };
}

const _textNoteBoundCache = new WeakMap();

function getTextPadX(w) {
  return Math.min(8, Math.max(0, Math.floor(((w || 0) - 12) / 2)));
}

function getNotePadX(w) {
  return Math.min(14, Math.max(0, Math.floor(((w || 0) - 14) / 2)));
}

function getTextMinWidth(o) {
  const limW = getTextMaxW();
  const fs = Math.min(96, getMaxObjFS(o));
  return Math.min(limW, Math.max(20, Math.ceil(fs * 1.6) + 12));
}

function getNoteMinWidth(o) {
  const limW = getNoteMaxW();
  const fs = Math.min(96, getMaxObjFS(o));
  return Math.min(limW, Math.max(36, Math.ceil(fs * 2.0) + 20));
}

function getObjBaseRichStyle(o, customFs = null, customCol = null) {
  return {
    fs: customFs || getFS(o),
    ff: (o && o.ff) || 'sans',
    bold: !!(o && o.bold),
    italic: !!(o && o.italic),
    underline: !!(o && o.underline),
    color: customCol || (o && o.tc) || '#ffffff'
  };
}

function getTextMinHeight(o, w) {
  const effW = w || getTextMaxW();
  const padX2 = getTextPadX(effW) * 2, PAD_Y = 12;
  const lh = Math.max(1, getLH(o));
  if (!(o.t || '').trim()) return Math.max(lh + PAD_Y, 14);
  const lay = layoutRichLines(ctx, o.t, o.runs, getObjBaseRichStyle(o), Math.max(1, effW - padX2), true);
  return Math.max(lh + PAD_Y, Math.ceil(lay.totalH) + PAD_Y);
}

function getNoteMinHeight(o, w) {
  const effW = w || getNoteMaxW();
  const padX2 = getNotePadX(effW) * 2, PAD_Y = 28;
  const lh = Math.max(1, getLH(o));
  if (!(o.t || '').trim()) return Math.max(36, lh + PAD_Y);
  const lay = layoutRichLines(ctx, o.t, o.runs, getObjBaseRichStyle(o), Math.max(1, effW - padX2), true);
  return Math.max(lh + PAD_Y, Math.ceil(lay.totalH) + PAD_Y);
}

function ensureTextNoteBounds(o) {
  if (!o || (o.type !== 'note' && o.type !== 'text')) return;
  const limW = o.type === 'note' ? getNoteMaxW() : getTextMaxW();
  if (o.customW) {
    o.customW = Math.max(1, Math.round(o.customW));
    o.w = o.customW;
  } else {
    const minW = o.type === 'note' ? getNoteMinWidth(o) : getTextMinWidth(o);
    if (!o.w || o.w > limW || o.w < minW) {
      o.w = Math.min(limW, Math.max(minW, o.w || (o.type === 'note' ? 195 : 140)));
    }
  }
  const key = `${o.w}|${o.customW || 0}|${limW}|${o.fs}|${o.ff}|${o.bold ? 1 : 0}|${o.italic ? 1 : 0}|${runsCacheKey(o.runs)}|${o.t || ''}`;
  if (_textNoteBoundCache.get(o) !== key) {
    const minH = o.type === 'note' ? getNoteMinHeight(o, o.w) : getTextMinHeight(o, o.w);
    if (!o.h || o.h < minH || o.type === 'text') {
      o.h = o.type === 'text' ? minH : Math.max(o.h || 0, minH);
    }
    _textNoteBoundCache.set(o, key);
  }
}

function fitText(o) {
  const PAD_Y = 12;
  const lh = getLH(o);
  const limW = getTextMaxW();
  const baseSt = getObjBaseRichStyle(o);
  if (o.customW) {
    o.customW = Math.max(1, Math.round(o.customW));
    o.w = o.customW;
    const padX2 = getTextPadX(o.w) * 2;
    const lay = layoutRichLines(ctx, o.t || '', o.runs, baseSt, Math.max(1, o.w - padX2), true);
    o.h = Math.max(lh + PAD_Y, Math.ceil(lay.totalH) + PAD_Y);
  } else {
    const minW = getTextMinWidth(o);
    const maxPx2 = getTextPadX(limW) * 2;
    const lay = layoutRichLines(ctx, o.t || '', o.runs, baseSt, Math.max(1, limW - maxPx2), true);
    const widest = Math.max(1, lay.maxLineW);
    o.w = Math.min(limW, Math.max(minW, Math.ceil(widest) + maxPx2 + (limW >= 28 ? 4 : 0)));
    const finalPx2 = getTextPadX(o.w) * 2;
    const lay2 = finalPx2 !== maxPx2 ? layoutRichLines(ctx, o.t || '', o.runs, baseSt, Math.max(1, o.w - finalPx2), true) : lay;
    o.h = Math.max(lh + PAD_Y, Math.ceil(lay2.totalH) + PAD_Y);
  }
  _textNoteBoundCache.set(o, `${o.w}|${o.customW || 0}|${limW}|${o.fs}|${o.ff}|${o.bold ? 1 : 0}|${o.italic ? 1 : 0}|${runsCacheKey(o.runs)}|${o.t || ''}`);
}

function fitNote(o) {
  const PAD_Y = 28;
  const lh = getLH(o);
  const limW = getNoteMaxW();
  const baseSt = getObjBaseRichStyle(o);
  if (!(o.t || '').trim()) {
    o.w = o.customW ? Math.max(1, Math.round(o.customW)) : Math.min(limW, 140);
    if (o.customW) o.customW = o.w;
    o.h = Math.max(64, lh + PAD_Y);
    _textNoteBoundCache.set(o, `${o.w}|${o.customW || 0}|${limW}|${o.fs}|${o.ff}|${o.bold ? 1 : 0}|${o.italic ? 1 : 0}|${runsCacheKey(o.runs)}|${o.t || ''}`);
    return;
  }
  if (o.customW) {
    o.customW = Math.max(1, Math.round(o.customW));
    o.w = o.customW;
    const padX2 = getNotePadX(o.w) * 2;
    const lay = layoutRichLines(ctx, o.t, o.runs, baseSt, Math.max(1, o.w - padX2), true);
    o.h = Math.max(lh + PAD_Y, Math.ceil(lay.totalH) + PAD_Y);
  } else {
    const minW = getNoteMinWidth(o);
    const maxPx2 = getNotePadX(limW) * 2;
    const lay = layoutRichLines(ctx, o.t, o.runs, baseSt, Math.max(1, limW - maxPx2), true);
    const widest = Math.max(1, lay.maxLineW);
    o.w = Math.min(limW, Math.max(minW, Math.ceil(widest) + maxPx2 + (limW >= 36 ? 4 : 0)));
    const finalPx2 = getNotePadX(o.w) * 2;
    const lay2 = finalPx2 !== maxPx2 ? layoutRichLines(ctx, o.t, o.runs, baseSt, Math.max(1, o.w - finalPx2), true) : lay;
    o.h = Math.max(lh + PAD_Y, Math.ceil(lay2.totalH) + PAD_Y);
  }
  _textNoteBoundCache.set(o, `${o.w}|${o.customW || 0}|${limW}|${o.fs}|${o.ff}|${o.bold ? 1 : 0}|${o.italic ? 1 : 0}|${runsCacheKey(o.runs)}|${o.t || ''}`);
}

function getChecklistLayout(o) {
  const fs = o.fs || 15;
  const lh = Math.round(fs * 1.42);
  const w = Math.max(220, o.w || 280);
  const items = Array.isArray(o.items) ? o.items : [];
  const doneCount = items.filter(it => it && it.done).length;
  const total = items.length;
  const titleMaxFs = (() => {
    let m = Math.max(13, Math.round(fs * 0.96));
    if (Array.isArray(o.titleRuns)) {
      for (const r of o.titleRuns) if (r && r.fs && r.fs > m) m = r.fs;
    }
    return m;
  })();
  const headerH = Math.max(48, Math.round(Math.max(fs * 2.75, titleMaxFs * 1.9 + 20)));
  const titleRect = { x: o.x + 36, y: o.y + 8, w: Math.max(60, w - 36 - 76), h: headerH - 20 };
  const progRect = { x: o.x + 14, y: o.y + headerH - 9, w: Math.max(40, w - 28), h: 5 };
  const boxSz = Math.max(16, Math.round(fs * 1.06));
  const chkX = o.x + 19;
  const textX = chkX + boxSz + 9;
  const delW = 22;
  const delX = o.x + w - 12 - delW;
  const textW = Math.max(50, delX - textX - 6);
  const rowPadY = 6;
  let curY = o.y + headerH + 8;

  const itemBaseStyle = { fs, ff: o.ff || 'sans', bold: !!o.bold, italic: !!o.italic, underline: !!o.underline, color: '#f4f4f5' };
  const rows = items.map((it, idx) => {
    const rawText = (it && it.t) ? String(it.t) : '';
    const richLay = rawText ? layoutRichLines(ctx, rawText, it && it.runs, itemBaseStyle, textW, false) : null;
    const lines = richLay && richLay.lines.length ? richLay.lines.map(wl => wl.text) : [''];
    const textTotalH = richLay ? Math.max(lh, richLay.totalH) : lh;
    const rowH = Math.max(Math.round(fs * 2.0), textTotalH + rowPadY * 2);
    const rowY = curY;
    const rowObj = {
      idx,
      item: it,
      y: rowY,
      h: rowH,
      lines,
      richLines: richLay ? richLay.lines : null,
      gripRect: { x: o.x + 4, y: rowY, w: 14, h: rowH },
      chkRect: { x: chkX - 3, y: rowY + (rowH - boxSz) / 2 - 3, w: boxSz + 6, h: boxSz + 6 },
      chkDraw: { x: chkX, y: rowY + (rowH - boxSz) / 2, w: boxSz, h: boxSz },
      textRect: { x: textX, y: rowY + rowPadY, w: textW, h: Math.max(lh, rowH - rowPadY * 2) },
      delRect: { x: delX, y: rowY + (rowH - 22) / 2, w: delW, h: 22 }
    };
    curY += rowH + 3;
    return rowObj;
  });

  const footerY = curY + 5;
  const footerH = Math.max(32, Math.round(fs * 2.0));
  const clearRect = doneCount > 0 ? { x: o.x + w - 102, y: footerY + 2, w: 90, h: footerH - 4 } : null;
  const addRect = doneCount > 0
    ? { x: o.x + 12, y: footerY, w: Math.max(90, w - 24 - 96), h: footerH }
    : { x: o.x + 12, y: footerY, w: Math.max(90, w - 24), h: footerH };
  const minW = 220;
  const minH = (footerY - o.y) + footerH + 12;

  return { fs, lh, w, items, doneCount, total, headerH, titleRect, progRect, boxSz, rows, footerY, footerH, clearRect, addRect, minW, minH };
}

function inRect(pt, r) {
  return !!r && pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
}

function pickChecklistPart(o, p) {
  if (!o || o.type !== 'checklist') return null;
  const lp = toLocal(o, p);
  const lay = getChecklistLayout(o);
  for (const row of lay.rows) {
    if (inRect(lp, row.delRect)) return { kind: 'del', idx: row.idx };
    if (inRect(lp, row.chkRect)) return { kind: 'chk', idx: row.idx };
    if (inRect(lp, row.gripRect)) return { kind: 'grip', idx: row.idx };
    if (lp.x >= o.x + 12 && lp.x <= o.x + lay.w - 12 && lp.y >= row.y && lp.y <= row.y + row.h) {
      return { kind: 'text', idx: row.idx };
    }
  }
  if (lay.clearRect && inRect(lp, lay.clearRect)) return { kind: 'clear' };
  if (inRect(lp, lay.addRect)) return { kind: 'add' };
  if (lp.x >= o.x + 8 && lp.x <= o.x + lay.w - 8 && lp.y >= o.y && lp.y <= o.y + lay.headerH - 8) {
    return { kind: 'title' };
  }
  return null;
}

function fitChecklist(o, shrinkH = false) {
  if (!Array.isArray(o.items)) o.items = [];
  o.w = Math.max(220, o.w || 280);
  const lay = getChecklistLayout(o);
  o.h = shrinkH ? lay.minH : Math.max(o.h || 0, lay.minH);
}

function createDefaultTable(x, y, w = 420, h = 164, col = '#38bdf8') {
  const o = {
    id: ++uid, type: 'table', x, y, w: Math.max(210, w), h: Math.max(120, h),
    rows: 4, cols: 3, c: col, bg: '#141419', fs: 15, s: 2,
    colRatios: [1 / 3, 1 / 3, 1 / 3],
    cells: [
      ['Coluna 1', 'Coluna 2', 'Coluna 3'],
      ['', '', ''],
      ['', '', ''],
      ['', '', '']
    ]
  };
  fitTableToText(o);
  return o;
}

function getTableMinRowsH(o) {
  const fs = o.fs || 15, lh = Math.round(fs * 1.38);
  const baseMinH = Math.max(28, lh + 14);
  const minRowH = [];
  for (let r = 0; r < o.rows; r++) {
    let maxTextH = lh;
    const baseSt = { fs, ff: o.ff || 'sans', bold: !!(r === 0 || o.bold), italic: !!o.italic, underline: !!o.underline };
    for (let c = 0; c < o.cols; c++) {
      const cw = o.w * o.colRatios[c];
      const txt = o.cells[r][c] || '';
      if (txt) {
        const cRuns = o.cellRuns && o.cellRuns[r + ',' + c];
        const lay = layoutRichLines(ctx, txt, cRuns, baseSt, Math.max(22, cw - 16), true);
        if (lay.totalH > maxTextH) maxTextH = lay.totalH;
      }
    }
    minRowH.push(Math.max(baseMinH, Math.ceil(maxTextH) + 14));
  }
  return minRowH;
}

function normalizeTableCells(o) {
  o.rows = Math.max(1, o.rows || (o.cells ? o.cells.length : 4));
  o.cols = Math.max(1, o.cols || (o.cells && o.cells[0] ? o.cells[0].length : 3));
  if (!Array.isArray(o.cells)) o.cells = [];
  while (o.cells.length < o.rows) o.cells.push(Array(o.cols).fill(''));
  if (o.cells.length > o.rows) o.cells.length = o.rows;
  for (let r = 0; r < o.rows; r++) {
    if (!Array.isArray(o.cells[r])) o.cells[r] = [];
    while (o.cells[r].length < o.cols) o.cells[r].push('');
    if (o.cells[r].length > o.cols) o.cells[r].length = o.cols;
  }
}

function fitTableToText(o) {
  normalizeTableCells(o);
  const fs = o.fs || 15;
  const MIN_COL_W = 56, MAX_COL_W = 320, CELL_PAD_X = 20;
  const calcTargets = new Set(
    (o.calcRules || []).filter(rl => rl.targetMode !== 'panel' && rl.tr >= 0 && rl.tc >= 0)
      .map(rl => rl.tr + ',' + rl.tc)
  );
  const colWidths = [];
  for (let c = 0; c < o.cols; c++) {
    let bestW = MIN_COL_W;
    for (let r = 0; r < o.rows; r++) {
      const txt = o.cells[r][c] || '';
      const extraBadge = calcTargets.has(r + ',' + c) ? 12 : 0;
      if (!txt) {
        if (extraBadge) bestW = Math.max(bestW, MIN_COL_W + extraBadge);
        continue;
      }
      const cRuns = o.cellRuns && o.cellRuns[r + ',' + c];
      let maxLineW = 0;
      if (cRuns && cRuns.length) {
        const baseSt = { fs, ff: o.ff || 'sans', bold: !!(r === 0 || o.bold), italic: !!o.italic, underline: !!o.underline };
        maxLineW = layoutRichLines(ctx, txt, cRuns, baseSt, MAX_COL_W - CELL_PAD_X, true).maxLineW;
      } else {
        ctx.font = `${o.italic ? 'italic ' : ''}${(r === 0 || o.bold) ? '700 ' : ''}${fs}px ${getFontCss(o.ff)}`;
        txt.split('\n').forEach(l => {
          const tk = parseTaskLine(l);
          const w = ctx.measureText(tk ? tk.rest : l).width + (tk ? fs * 1.35 : 0);
          if (w > maxLineW) maxLineW = w;
        });
      }
      const needed = Math.ceil(maxLineW) + CELL_PAD_X + extraBadge;
      bestW = Math.max(bestW, Math.min(MAX_COL_W, needed));
    }
    colWidths.push(bestW);
  }
  const totalW = colWidths.reduce((a, b) => a + b, 0) || o.cols * MIN_COL_W;
  o.w = totalW;
  o.colRatios = colWidths.map(w => w / totalW);
  const minRowH = getTableMinRowsH(o);
  o.h = minRowH.reduce((a, b) => a + b, 0);
  return minRowH;
}

function ensureTableMetrics(o) {
  normalizeTableCells(o);
  if (!Array.isArray(o.colRatios) || o.colRatios.length !== o.cols) {
    o.colRatios = Array(o.cols).fill(1 / o.cols);
  } else {
    const sum = o.colRatios.reduce((a, b) => a + Math.max(0.05, b || 0), 0) || 1;
    o.colRatios = o.colRatios.map(v => Math.max(0.05, v || 0) / sum);
  }
  o.w = Math.max(o.cols * 56, o.w || 420);
  const minRowH = getTableMinRowsH(o);
  const totalMinH = minRowH.reduce((a, b) => a + b, 0);
  if (!o.h || o.h < totalMinH) o.h = totalMinH;
  return minRowH;
}

function getTableLayout(o) {
  const minRowH = ensureTableMetrics(o);
  const totalMinH = minRowH.reduce((a, b) => a + b, 0);
  const extra = Math.max(0, o.h - totalMinH) / o.rows;
  const colW = o.colRatios.map(r => o.w * r);
  const colX = [];
  let cx = o.x;
  for (let c = 0; c < o.cols; c++) { colX.push(cx); cx += colW[c]; }
  const rowH = minRowH.map(h => h + extra);
  const rowY = [];
  let ry = o.y;
  for (let r = 0; r < o.rows; r++) { rowY.push(ry); ry += rowH[r]; }
  return { colX, colW, rowY, rowH };
}

function pickTableCell(o, p) {
  const lp = toLocal(o, p);
  const { colX, colW, rowY, rowH } = getTableLayout(o);
  let rIdx = -1, cIdx = -1;
  for (let r = 0; r < o.rows; r++) if (lp.y >= rowY[r] && lp.y <= rowY[r] + rowH[r]) { rIdx = r; break; }
  for (let c = 0; c < o.cols; c++) if (lp.x >= colX[c] && lp.x <= colX[c] + colW[c]) { cIdx = c; break; }
  if (rIdx < 0 || cIdx < 0) return null;
  return { r: rIdx, c: cIdx };
}

function pickTableColDivider(o, p) {
  if (!o || o.type !== 'table' || o.locked || o.cols < 2) return null;
  if (pickResizeCorner(o, p) || pickRotHandle(o, p)) return null;
  const lp = toLocal(o, p);
  if (lp.y < o.y || lp.y > o.y + o.h) return null;
  const { colX } = getTableLayout(o);
  const tol = 5.5 / cam.z;
  for (let c = 1; c < o.cols; c++) {
    if (Math.abs(lp.x - colX[c]) <= tol) return c;
  }
  return null;
}

function tableAddRow(o) {
  ensureTableMetrics(o);
  o.cells.push(Array(o.cols).fill(''));
  o.rows = o.cells.length;
  fitTableToText(o);
}
function tableDelRow(o) {
  ensureTableMetrics(o);
  if (o.rows <= 1) return;
  const removedIdx = o.rows - 1;
  o.cells.pop();
  o.rows = o.cells.length;
  if (o.rowColors) delete o.rowColors[removedIdx];
  if (o.rowTextColors) delete o.rowTextColors[removedIdx];
  if (o.rowAligns) delete o.rowAligns[removedIdx];
  if (o.cellColors) { for (let c = 0; c < o.cols; c++) delete o.cellColors[removedIdx + ',' + c]; }
  if (o.cellTextColors) { for (let c = 0; c < o.cols; c++) delete o.cellTextColors[removedIdx + ',' + c]; }
  if (o.cellAligns) { for (let c = 0; c < o.cols; c++) delete o.cellAligns[removedIdx + ',' + c]; }
  if (o.cellRuns) { for (let c = 0; c < o.cols; c++) delete o.cellRuns[removedIdx + ',' + c]; }
  fitTableToText(o);
}
function tableAddCol(o) {
  ensureTableMetrics(o);
  o.cells.forEach((row, r) => row.push(r === 0 ? 'Coluna ' + (o.cols + 1) : ''));
  o.cols += 1;
  fitTableToText(o);
}
function tableDelCol(o) {
  ensureTableMetrics(o);
  if (o.cols <= 1) return;
  const removedCol = o.cols - 1;
  o.cells.forEach(row => row.pop());
  o.cols -= 1;
  if (o.colColors) delete o.colColors[removedCol];
  if (o.rowTextColors) delete o.colTextColors?.[removedCol];
  if (o.colTextColors) delete o.colTextColors[removedCol];
  if (o.colAligns) delete o.colAligns[removedCol];
  if (o.cellColors) { for (let r = 0; r < o.rows; r++) delete o.cellColors[r + ',' + removedCol]; }
  if (o.cellTextColors) { for (let r = 0; r < o.rows; r++) delete o.cellTextColors[r + ',' + removedCol]; }
  if (o.cellAligns) { for (let r = 0; r < o.rows; r++) delete o.cellAligns[r + ',' + removedCol]; }
  if (o.cellRuns) { for (let r = 0; r < o.rows; r++) delete o.cellRuns[r + ',' + removedCol]; }
  fitTableToText(o);
}

function objBox(o) {
  if (o.type === 'kanban') {
    if (o.kbMinimized) return { x: o.x, y: o.y, w: 56, h: 56 };
    return { x: o.x, y: o.y, w: o.w || 960, h: o.h || 540 };
  }
  if (o.type === 'calc') return { x: o.x, y: o.y, w: o.w || 276, h: o.h || 386 };
  if (o.type === 'text' && (!o.w || !o.h)) fitText(o);
  if ((o.type === 'text' || o.type === 'note') && o !== editing) ensureTextNoteBounds(o);
  if (o.type === 'checklist' && (!o.w || !o.h)) fitChecklist(o);
  if (o.type === 'table') ensureTableMetrics(o);
  return { x: o.x, y: o.y, w: o.w, h: o.h };
}

function cornerPosLocal(o, corner) {
  const b = objBox(o);
  if (corner === 'nw') return { x: b.x, y: b.y };
  if (corner === 'ne') return { x: b.x + b.w, y: b.y };
  if (corner === 'se') return { x: b.x + b.w, y: b.y + b.h };
  if (corner === 'sw') return { x: b.x, y: b.y + b.h };
  if (corner === 'n')  return { x: b.x + b.w / 2, y: b.y };
  if (corner === 'e')  return { x: b.x + b.w, y: b.y + b.h / 2 };
  if (corner === 's')  return { x: b.x + b.w / 2, y: b.y + b.h };
  if (corner === 'w')  return { x: b.x, y: b.y + b.h / 2 };
  return { x: b.x + b.w, y: b.y + b.h };
}

function getResizeCursor(handle, rot = 0) {
  const baseDeg = { e: 0, se: 45, s: 90, sw: 135, w: 180, nw: -135, n: -90, ne: -45 }[handle] ?? 45;
  let deg = (baseDeg + (rot || 0) * 180 / Math.PI) % 180;
  if (deg < 0) deg += 180;
  if (deg < 22.5 || deg >= 157.5) return 'ew-resize';
  if (deg < 67.5) return 'nwse-resize';
  if (deg < 112.5) return 'ns-resize';
  return 'nesw-resize';
}

function rotHandlePosLocal(o) {
  const b = objBox(o);
  return { x: b.x + b.w / 2, y: b.y - 28 / cam.z };
}

function pickRotHandle(o, p) {
  if (!isRotatable(o) || o.locked) return false;
  const lp = toLocal(o, p);
  const rp = rotHandlePosLocal(o);
  return Math.hypot(lp.x - rp.x, lp.y - rp.y) <= 10 / cam.z;
}

function pickResizeCorner(o, p) {
  if (!o || o.locked) return null;
  if (o.type === 'text') {
    const lp = toLocal(o, p);
    const pad = 4 / cam.z;
    const b = objBox(o);
    const r = 9.5 / cam.z;
    for (const c of CORNERS) {
      const cp = {
        x: c.includes('w') ? b.x - pad : b.x + b.w + pad,
        y: c.includes('n') ? b.y - pad : b.y + b.h + pad
      };
      if (Math.hypot(lp.x - cp.x, lp.y - cp.y) <= r) return c;
    }
    for (const sh of ['w', 'e']) {
      const sp = {
        x: sh === 'w' ? b.x - pad : b.x + b.w + pad,
        y: b.y + b.h / 2
      };
      if (Math.hypot(lp.x - sp.x, lp.y - sp.y) <= 9 / cam.z) return sh;
    }
    const tol = 6.5 / cam.z;
    const cyGap = Math.min(11 / cam.z, (b.h + 2 * pad) * 0.25);
    if (lp.y >= b.y - pad + cyGap && lp.y <= b.y + b.h + pad - cyGap) {
      const dl = Math.abs(lp.x - (b.x - pad));
      const dr = Math.abs(lp.x - (b.x + b.w + pad));
      if (dl <= tol && dl <= dr) return 'w';
      if (dr <= tol) return 'e';
    }
    return null;
  }
  if (!isResizable(o)) return null;
  const lp = toLocal(o, p);
  const r = 9.5 / cam.z;
  for (const c of CORNERS) {
    const cp = cornerPosLocal(o, c);
    if (Math.hypot(lp.x - cp.x, lp.y - cp.y) <= r) return c;
  }
  // Quando uma imagem está em modo explícito de corte, deixa os 4 lados para o recorte
  if (o.type === 'image' && cropModeId === o.id) return null;

  for (const sh of SIDE_HANDLES) {
    const sp = cornerPosLocal(o, sh);
    if (Math.hypot(lp.x - sp.x, lp.y - sp.y) <= 9 / cam.z) return sh;
  }
  // Também permite puxar qualquer trecho das 4 bordas (topo, baixo, esquerda, direita)
  const b = objBox(o);
  const tol = 6.5 / cam.z;
  const cxGap = Math.min(11 / cam.z, b.w * 0.22);
  const cyGap = Math.min(11 / cam.z, b.h * 0.22);
  let best = null, bestD = Infinity;
  if (lp.x >= b.x + cxGap && lp.x <= b.x + b.w - cxGap) {
    const dt = Math.abs(lp.y - b.y);
    if (dt <= tol && dt < bestD) { bestD = dt; best = 'n'; }
    const db = Math.abs(lp.y - (b.y + b.h));
    if (db <= tol && db < bestD) { bestD = db; best = 's'; }
  }
  if (lp.y >= b.y + cyGap && lp.y <= b.y + b.h - cyGap) {
    const dl = Math.abs(lp.x - b.x);
    if (dl <= tol && dl < bestD) { bestD = dl; best = 'w'; }
    const dr = Math.abs(lp.x - (b.x + b.w));
    if (dr <= tol && dr < bestD) { bestD = dr; best = 'e'; }
  }
  return best;
}

function getCrop(o) {
  const c = o && o.crop;
  return c ? { l: c.l || 0, t: c.t || 0, r: c.r || 0, b: c.b || 0 } : { l: 0, t: 0, r: c.r || 0, b: c.b || 0 };
}
function hasCrop(o) {
  return !!(o && o.crop && (o.crop.l > 1e-4 || o.crop.t > 1e-4 || o.crop.r > 1e-4 || o.crop.b > 1e-4));
}

function pickCropEdge(o, p) {
  if (!o || o.type !== 'image' || o.locked || cropModeId !== o.id) return null;
  if (pickResizeCorner(o, p) || pickRotHandle(o, p)) return null;
  for (const s of SIDES) {
    const hp = sideHandlePos(o, s);
    if (Math.hypot(p.x - hp.x, p.y - hp.y) <= 9 / cam.z) return null;
  }
  const lp = toLocal(o, p);
  const b = objBox(o);
  const tol = 8 / cam.z;
  const cxGap = Math.min(13 / cam.z, b.w * 0.25);
  const cyGap = Math.min(13 / cam.z, b.h * 0.25);
  let best = null, bestD = Infinity;

  if (lp.x >= b.x + cxGap && lp.x <= b.x + b.w - cxGap) {
    const dt = Math.abs(lp.y - b.y);
    if (dt <= tol && dt < bestD) { bestD = dt; best = 'top'; }
    const db = Math.abs(lp.y - (b.y + b.h));
    if (db <= tol && db < bestD) { bestD = db; best = 'bottom'; }
  }
  if (lp.y >= b.y + cyGap && lp.y <= b.y + b.h - cyGap) {
    const dl = Math.abs(lp.x - b.x);
    if (dl <= tol && dl < bestD) { bestD = dl; best = 'left'; }
    const dr = Math.abs(lp.x - (b.x + b.w));
    if (dr <= tol && dr < bestD) { bestD = dr; best = 'right'; }
  }
  return best;
}

// ---------- Conectores & Setas Curvas ----------
let _arrowGeomDepth = 0;

function parseLineSideParam(side) {
  if (!side) return 0.5;
  if (side === 'line_a') return 0;
  if (side === 'line_q1') return 0.25;
  if (side === 'line_mid') return 0.5;
  if (side === 'line_q3') return 0.75;
  if (side === 'line_b') return 1;
  if (typeof side === 'string' && side.startsWith('t:')) {
    const v = parseFloat(side.slice(2));
    if (Number.isFinite(v)) return Math.max(0, Math.min(1, v));
  }
  return 0.5;
}

function getConnectorSides(o) {
  if (o && o.type === 'arrow') {
    if (sel.size === 1 && sel.has(o.id)) return ['line_q1', 'line_q3'];
    return ['line_a', 'line_q1', 'line_mid', 'line_q3', 'line_b'];
  }
  return SIDES;
}

function pointOnArrowAt(o, t) {
  const g = arrowGeom(o);
  const tc = Math.max(0, Math.min(1, t));
  if (!g.curved) {
    return { x: g.a.x + (g.b.x - g.a.x) * tc, y: g.a.y + (g.b.y - g.a.y) * tc };
  }
  return bezierPt(g.a, g.cp1, g.cp2, g.b, tc);
}

function closestParamOnArrow(o, p) {
  const g = arrowGeom(o);
  if (!g.curved) {
    const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, l2 = dx * dx + dy * dy;
    if (!l2) return 0.5;
    return Math.max(0, Math.min(1, ((p.x - g.a.x) * dx + (p.y - g.a.y) * dy) / l2));
  }
  let bestT = 0.5, bestD = Infinity;
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const q = bezierPt(g.a, g.cp1, g.cp2, g.b, t);
    const d = (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y);
    if (d < bestD) { bestD = d; bestT = t; }
  }
  const dt = 1 / steps;
  for (let j = -4; j <= 4; j++) {
    const t = Math.max(0, Math.min(1, bestT + (j * dt) / 4));
    const q = bezierPt(g.a, g.cp1, g.cp2, g.b, t);
    const d = (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y);
    if (d < bestD) { bestD = d; bestT = t; }
  }
  return bestT;
}

function hasArrowDep(targetId, selfArrowId, visited = new Set()) {
  if (!targetId || !selfArrowId) return false;
  if (targetId === selfArrowId) return true;
  if (visited.has(targetId)) return false;
  visited.add(targetId);
  const tObj = get(targetId);
  if (!tObj || tObj.type !== 'arrow') return false;
  return hasArrowDep(tObj.a && tObj.a.id, selfArrowId, visited) || hasArrowDep(tObj.b && tObj.b.id, selfArrowId, visited);
}

function sideNormal(side, o = null) {
  if (o && o.type === 'arrow') return null;
  let n = null;
  if (side === 'top')    n = { x: 0, y: -1 };
  if (side === 'right')  n = { x: 1, y: 0 };
  if (side === 'bottom') n = { x: 0, y: 1 };
  if (side === 'left')   n = { x: -1, y: 0 };
  if (!n) return null;
  if (o && o.rot) {
    const c = Math.cos(o.rot), s = Math.sin(o.rot);
    return { x: n.x * c - n.y * s, y: n.x * s + n.y * c };
  }
  return n;
}

function oppositeSide(side) {
  return ({ left: 'right', right: 'left', top: 'bottom', bottom: 'top' })[side] || 'left';
}

function sideAnchorPoint(o, side, pad = 3) {
  if (o && o.type === 'arrow') {
    return pointOnArrowAt(o, parseLineSideParam(side));
  }
  const b = objBox(o);
  let pt;
  if (o.type === 'brace_right') {
    if (side === 'top')         pt = { x: b.x, y: b.y - pad };
    else if (side === 'right')  pt = { x: b.x + b.w + pad, y: b.y + b.h / 2 };
    else if (side === 'bottom') pt = { x: b.x, y: b.y + b.h + pad };
    else if (side === 'left')   pt = { x: b.x - pad, y: b.y + b.h / 2 };
    else pt = { x: b.x + b.w + pad, y: b.y + b.h / 2 };
    return toWorld(o, pt);
  }
  if (o.type === 'brace_left') {
    if (side === 'top')         pt = { x: b.x + b.w, y: b.y - pad };
    else if (side === 'left')   pt = { x: b.x - pad, y: b.y + b.h / 2 };
    else if (side === 'bottom') pt = { x: b.x + b.w, y: b.y + b.h + pad };
    else if (side === 'right')  pt = { x: b.x + b.w + pad, y: b.y + b.h / 2 };
    else pt = { x: b.x - pad, y: b.y + b.h / 2 };
    return toWorld(o, pt);
  }
  if (side === 'top')    pt = { x: b.x + b.w / 2, y: b.y - pad };
  else if (side === 'right')  pt = { x: b.x + b.w + pad, y: b.y + b.h / 2 };
  else if (side === 'bottom') pt = { x: b.x + b.w / 2, y: b.y + b.h + pad };
  else if (side === 'left')   pt = { x: b.x - pad, y: b.y + b.h / 2 };
  else pt = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  return toWorld(o, pt);
}

function sideHandlePos(o, side) {
  if (o && o.type === 'arrow') {
    return pointOnArrowAt(o, parseLineSideParam(side));
  }
  const b = objBox(o);
  const isSingleSel = (sel.size === 1 && sel.has(o.id)) || (o.type === 'kanban' && kbSelectedId === o.id) || (o.type === 'calc' && calcState.focused);
  const baseGap = (isSingleSel && (isResizable(o) || o.type === 'kanban' || o.type === 'calc') ? 24 : 14) / cam.z;
  const topGap = (isSingleSel && isRotatable(o)) ? (48 / cam.z) : baseGap;
  let pt;
  if (o.type === 'brace_right') {
    if (side === 'top')         pt = { x: b.x, y: b.y - topGap };
    else if (side === 'right')  pt = { x: b.x + b.w + baseGap, y: b.y + b.h / 2 };
    else if (side === 'bottom') pt = { x: b.x, y: b.y + b.h + baseGap };
    else if (side === 'left')   pt = { x: b.x - baseGap, y: b.y + b.h / 2 };
    else pt = { x: b.x + b.w + baseGap, y: b.y + b.h / 2 };
    return toWorld(o, pt);
  }
  if (o.type === 'brace_left') {
    if (side === 'top')         pt = { x: b.x + b.w, y: b.y - topGap };
    else if (side === 'left')   pt = { x: b.x - baseGap, y: b.y + b.h / 2 };
    else if (side === 'bottom') pt = { x: b.x + b.w, y: b.y + b.h + baseGap };
    else if (side === 'right')  pt = { x: b.x + b.w + baseGap, y: b.y + b.h / 2 };
    else pt = { x: b.x - baseGap, y: b.y + b.h / 2 };
    return toWorld(o, pt);
  }
  if (side === 'top')    pt = { x: b.x + b.w / 2, y: b.y - topGap };
  else if (side === 'right')  pt = { x: b.x + b.w + baseGap, y: b.y + b.h / 2 };
  else if (side === 'bottom') pt = { x: b.x + b.w / 2, y: b.y + b.h + baseGap };
  else if (side === 'left')   pt = { x: b.x - baseGap, y: b.y + b.h / 2 };
  else pt = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  return toWorld(o, pt);
}

function bestSide(o, targetPt) {
  if (o && o.type === 'arrow') {
    const t = closestParamOnArrow(o, targetPt);
    return 't:' + t.toFixed(4);
  }
  if (o && (o.type === 'brace_right' || o.type === 'brace_left')) {
    const lp = toLocal(o, targetPt);
    const b = objBox(o);
    if (o.type === 'brace_right' && lp.x >= b.x + b.w * 0.35 && lp.y >= b.y + b.h * 0.12 && lp.y <= b.y + b.h * 0.88) {
      return 'right';
    }
    if (o.type === 'brace_left' && lp.x <= b.x + b.w * 0.65 && lp.y >= b.y + b.h * 0.12 && lp.y <= b.y + b.h * 0.88) {
      return 'left';
    }
  }
  let best = 'right', bestD = Infinity;
  for (const s of SIDES) {
    const pt = sideAnchorPoint(o, s);
    const d = Math.hypot(targetPt.x - pt.x, targetPt.y - pt.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

function endsWithSides(o) {
  if (_arrowGeomDepth > 10) {
    return { a: { x: o.a.x, y: o.a.y }, b: { x: o.b.x, y: o.b.y }, sideA: null, sideB: null, objA: null, objB: null };
  }
  _arrowGeomDepth++;
  try {
    const A = o.a.id && get(o.a.id);
    const B = o.b.id && get(o.b.id);
    const centerA = A ? objCenter(A) : { x: o.a.x, y: o.a.y };
    const centerB = B ? objCenter(B) : { x: o.b.x, y: o.b.y };
    const pad = o.fixed ? 0 : 3;
    const sA = A ? (o.a.side || bestSide(A, centerB)) : null;
    const ra = A ? sideAnchorPoint(A, sA, pad) : centerA;
    const sB = B ? (o.b.side || bestSide(B, ra)) : null;
    const rb = B ? sideAnchorPoint(B, sB, pad) : centerB;
    return { a: ra, b: rb, sideA: sA, sideB: sB, objA: A, objB: B };
  } finally {
    _arrowGeomDepth--;
  }
}

function bezierPt(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u*u*u*p0.x + 3*u*u*t*p1.x + 3*u*t*t*p2.x + t*t*t*p3.x,
    y: u*u*u*p0.y + 3*u*u*t*p1.y + 3*u*t*t*p2.y + t*t*t*p3.y
  };
}

function arrowGeom(o) {
  const { a, b, sideA, sideB, objA, objB } = endsWithSides(o);
  if (!o.curved) {
    return { curved: false, a, b, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, objA, objB };
  }
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const pull = Math.min(220, Math.max(36, dist * 0.42));
  const nA = sideNormal(sideA, objA), nB = sideNormal(sideB, objB);

  let cp1, cp2;
  if (nA && nB) {
    cp1 = { x: a.x + nA.x * pull, y: a.y + nA.y * pull };
    cp2 = { x: b.x + nB.x * pull, y: b.y + nB.y * pull };
  } else if (nA && !nB) {
    cp1 = { x: a.x + nA.x * pull, y: a.y + nA.y * pull };
    cp2 = { x: a.x + dx * 0.68 + nA.x * pull * 0.25, y: a.y + dy * 0.68 + nA.y * pull * 0.25 };
  } else if (!nA && nB) {
    cp1 = { x: a.x + dx * 0.32 + nB.x * pull * 0.25, y: a.y + dy * 0.32 + nB.y * pull * 0.25 };
    cp2 = { x: b.x + nB.x * pull, y: b.y + nB.y * pull };
  } else {
    const px = -dy / dist, py = dx / dist;
    const arch = Math.min(80, dist * 0.2);
    cp1 = { x: a.x + dx * 0.33 + px * arch, y: a.y + dy * 0.33 + py * arch };
    cp2 = { x: a.x + dx * 0.67 + px * arch, y: a.y + dy * 0.67 + py * arch };
  }
  if (o.cOff) {
    const k = 4 / 3;
    cp1.x += o.cOff.x * k; cp1.y += o.cOff.y * k;
    cp2.x += o.cOff.x * k; cp2.y += o.cOff.y * k;
  }
  const mid = bezierPt(a, cp1, cp2, b, 0.5);
  return { curved: true, a, b, cp1, cp2, mid, objA, objB };
}

function pickConnectorHandle(p) {
  const candidates = [];
  sel.forEach(id => { const o = get(id); if (isConnectable(o)) candidates.push(o); });
  if (kbSelectedId) { const kb = get(kbSelectedId); if (isConnectable(kb) && !candidates.includes(kb)) candidates.push(kb); }
  if (calcState.focused) { const co = typeof getCalcObj === 'function' ? getCalcObj() : null; if (isConnectable(co) && !candidates.includes(co)) candidates.push(co); }
  if (hoverObj && isConnectable(hoverObj) && !candidates.includes(hoverObj)) candidates.push(hoverObj);
  const r = 8.5 / cam.z;
  for (const o of candidates) {
    for (const side of getConnectorSides(o)) {
      const hp = sideHandlePos(o, side);
      if (Math.hypot(p.x - hp.x, p.y - hp.y) <= r) return { o, side, pt: sideAnchorPoint(o, side) };
    }
  }
  return null;
}

function hitForConnect(o, p) {
  if (!o) return false;
  if (o.type === 'kanban' || o.type === 'calc') {
    if (o.kbClosed || o.calcClosed) return false;
    const b = objBox(o);
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }
  return hit(o, p);
}

function snapTargetForArrow(p, excludeId, selfArrowId = 0, forbidLines = false) {
  const rHandle = 16 / cam.z;
  for (let i = objs.length - 1; i >= 0; i--) {
    const o = objs[i];
    if (!isConnectable(o) || o.id === excludeId || o.id === selfArrowId) continue;
    if (forbidLines && o.type === 'arrow') continue;
    if (selfArrowId && o.type === 'arrow' && hasArrowDep(o.id, selfArrowId)) continue;
    for (const side of getConnectorSides(o)) {
      const hp = sideHandlePos(o, side);
      if (Math.hypot(p.x - hp.x, p.y - hp.y) <= rHandle) return { o, side };
    }
  }
  for (let i = objs.length - 1; i >= 0; i--) {
    const o = objs[i];
    if (!isConnectable(o) || o.id === excludeId || o.id === selfArrowId || o.type === 'frame') continue;
    if (forbidLines && o.type === 'arrow') continue;
    if (selfArrowId && o.type === 'arrow' && hasArrowDep(o.id, selfArrowId)) continue;
    if (hitForConnect(o, p)) return { o, side: bestSide(o, p) };
  }
  return null;
}

function getFixedClusterIds(seedIds) {
  const res = new Set();
  const q = [];
  (seedIds || []).forEach(id => {
    const o = get(id);
    if (o && !res.has(o.id)) { res.add(o.id); q.push(o.id); }
  });
  while (q.length) {
    const curId = q.shift();
    for (const ar of objs) {
      if (ar.type !== 'arrow' || !ar.fixed || !ar.a.id || !ar.b.id) continue;
      let nxtId = 0;
      if (ar.a.id === curId) nxtId = ar.b.id;
      else if (ar.b.id === curId) nxtId = ar.a.id;
      if (!nxtId || res.has(nxtId)) continue;
      const nxt = get(nxtId);
      if (!nxt || nxt.kbClosed || nxt.calcClosed) continue;
      res.add(nxtId);
      q.push(nxtId);
    }
  }
  return res;
}

function enforceFixedLinks(anchorId) {
  const start = get(anchorId);
  if (!start || start.kbClosed || start.calcClosed) return;
  const visited = new Set([start.id]);
  const q = [start];
  while (q.length) {
    const cur = q.shift();
    for (const ar of objs) {
      if (ar.type !== 'arrow' || !ar.fixed || !ar.a.id || !ar.b.id) continue;
      let curEnd = null, otherEnd = null;
      if (ar.a.id === cur.id) { curEnd = ar.a; otherEnd = ar.b; }
      else if (ar.b.id === cur.id) { curEnd = ar.b; otherEnd = ar.a; }
      else continue;
      const other = get(otherEnd.id);
      if (!other || visited.has(other.id) || other.kbClosed || other.calcClosed) continue;
      visited.add(other.id);
      if (!other.locked) {
        const side = curEnd.side || bestSide(cur, objCenter(other));
        curEnd.side = side;
        otherEnd.side = oppositeSide(side);
        const cb = objBox(cur), ob = objBox(other);
        const gap = Math.max(4, Number(ar.fixedGap ?? 14));
        let nx = other.x, ny = other.y;
        if (side === 'right') { nx = cb.x + cb.w + gap; ny = cb.y + (cb.h - ob.h) / 2; }
        else if (side === 'left') { nx = cb.x - ob.w - gap; ny = cb.y + (cb.h - ob.h) / 2; }
        else if (side === 'bottom') { nx = cb.x + (cb.w - ob.w) / 2; ny = cb.y + cb.h + gap; }
        else if (side === 'top') { nx = cb.x + (cb.w - ob.w) / 2; ny = cb.y - ob.h - gap; }
        other.x = (other.type === 'kanban' || other.type === 'calc') ? Math.round(nx) : nx;
        other.y = (other.type === 'kanban' || other.type === 'calc') ? Math.round(ny) : ny;
      }
      q.push(other);
    }
  }
}

function captureClusterMove(rootIds) {
  const cluster = getFixedClusterIds(rootIds);
  const snaps = [];
  cluster.forEach(id => {
    const o = get(id);
    if (!o || o.locked) return;
    if (o.type === 'pen' || o.type === 'highlighter') snaps.push({ id: o.id, type: o.type, p: o.p.map(q => [q[0], q[1]]) });
    else if (o.type === 'arrow') snaps.push({ id: o.id, type: 'arrow', a: { ...o.a }, b: { ...o.b } });
    else snaps.push({ id: o.id, type: o.type, x: o.x, y: o.y });
  });
  return snaps;
}

function applyClusterMove(snaps, dx, dy) {
  snaps.forEach(s => {
    const o = get(s.id);
    if (!o) return;
    if (s.type === 'pen' || s.type === 'highlighter') o.p = s.p.map(q => [q[0] + dx, q[1] + dy]);
    else if (s.type === 'arrow') {
      ['a', 'b'].forEach(k => { if (!s[k].id) { o[k].x = s[k].x + dx; o[k].y = s[k].y + dy; } });
    } else {
      o.x = s.x + dx; o.y = s.y + dy;
    }
  });
}

// ---------- Bounding Box & Hit Test ----------
function bbox(o) {
  if (o.type === 'kanban') {
    if (o.kbClosed) return { x: o.x, y: o.y, w: 0, h: 0 };
    if (o.kbMinimized) return { x: o.x, y: o.y, w: 56, h: 56 };
    return { x: o.x, y: o.y, w: o.w || 960, h: o.h || 540 };
  }
  if (o.type === 'calc') {
    if (o.calcClosed) return { x: o.x, y: o.y, w: 0, h: 0 };
    return { x: o.x, y: o.y, w: o.w || 276, h: o.h || 386 };
  }
  if (o.type === 'arrow') {
    const g = arrowGeom(o);
    const hPad = ((o.heads && o.heads !== 'none') ? getArrowHeadSize(o) * 0.45 : 0) + (o.bw || 0);
    if (!g.curved) {
      return {
        x: Math.min(g.a.x, g.b.x) - hPad,
        y: Math.min(g.a.y, g.b.y) - hPad,
        w: Math.abs(g.a.x - g.b.x) + hPad * 2,
        h: Math.abs(g.a.y - g.b.y) + hPad * 2
      };
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i <= 16; i++) {
      const q = bezierPt(g.a, g.cp1, g.cp2, g.b, i / 16);
      x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y);
      x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
    }
    return { x: x0 - hPad, y: y0 - hPad, w: (x1 - x0) + hPad * 2, h: (y1 - y0) + hPad * 2 };
  }
  if (o.type === 'pen' || o.type === 'highlighter') {
    const pts = o.p || [];
    const n = pts.length;
    if (!n) return { x: 0, y: 0, w: 0, h: 0 };
    const pFirst = pts[0], pLast = pts[n - 1];
    const bKey = `${n}|${pFirst[0]}|${pFirst[1]}|${pLast[0]}|${pLast[1]}`;
    if (o._sBBox && o._sBBoxKey === bKey) return o._sBBox;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const px = pts[i][0], py = pts[i][1];
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
    }
    o._sBBoxKey = bKey;
    o._sBBox = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    return o._sBBox;
  }
  const b = objBox(o);
  if (!o.rot) return b;
  const pts = CORNERS.map(c => toWorld(o, cornerPosLocal(o, c)));
  const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function distSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  let t = l ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function hit(o, p) {
  if (o.type === 'kanban' || o.type === 'calc') return false;
  const m = 6 / cam.z;
  if (o.type === 'arrow') {
    const g = arrowGeom(o);
    const tol = Math.max(m + 3, (o.s || 3) / 2 + (o.bw || 0) + m);
    if (!g.curved) return distSeg(p, g.a, g.b) < tol;
    let prev = g.a;
    for (let i = 1; i <= 20; i++) {
      const cur = bezierPt(g.a, g.cp1, g.cp2, g.b, i / 20);
      if (distSeg(p, prev, cur) < tol) return true;
      prev = cur;
    }
    return false;
  }
  if (o.type === 'pen' || o.type === 'highlighter') {
    const sw = o.type === 'highlighter' ? Math.max(18, (o.s || 3) * 4) / 2 : (o.s || 3);
    if (o.p.length === 1) return Math.hypot(p.x - o.p[0][0], p.y - o.p[0][1]) < m + sw;
    for (let i = 1; i < o.p.length; i++)
      if (distSeg(p, { x: o.p[i - 1][0], y: o.p[i - 1][1] }, { x: o.p[i][0], y: o.p[i][1] }) < m + sw) return true;
    return false;
  }
  const lp = toLocal(o, p);
  const b = objBox(o);
  if (o.type === 'frame') {
    // No frame, acerta a barra de título no topo, as bordas, ou o fundo se nenhum filho estiver em cima
    if (lp.x >= b.x && lp.x <= b.x + b.w && lp.y >= b.y - 26 && lp.y <= b.y + b.h) return true;
    return false;
  }
  return lp.x >= b.x && lp.x <= b.x + b.w && lp.y >= b.y && lp.y <= b.y + b.h;
}

function pick(p) {
  // Prioriza itens normais antes de frames para que clicar dentro de um frame selecione os filhos primeiro
  for (let i = objs.length - 1; i >= 0; i--) {
    if (objs[i].type !== 'frame' && hit(objs[i], p)) return objs[i];
  }
  for (let i = objs.length - 1; i >= 0; i--) {
    if (objs[i].type === 'frame' && hit(objs[i], p)) return objs[i];
  }
  return null;
}

// Hit-test em checkbox clicável (em Card Checklist ou [ ] dentro de Texto/Post-it)
function tryToggleCheckboxAt(o, p) {
  if (!o || o.locked) return false;
  const lp = toLocal(o, p);
  if (o.type === 'checklist') {
    const clHit = pickChecklistPart(o, p);
    if (clHit && clHit.kind === 'chk' && o.items[clHit.idx]) {
      o.items[clHit.idx].done = !o.items[clHit.idx].done;
      commit(); draw();
      return true;
    }
    return false;
  }
  if (o.type === 'table') {
    const cell = pickTableCell(o, p);
    if (!cell) return false;
    const rawCell = (o.cells[cell.r] && o.cells[cell.r][cell.c]) || '';
    if (!rawCell.includes('[')) return false;
    const { colX, colW, rowY } = getTableLayout(o);
    const fs = o.fs || 15;
    const baseSt = { fs, ff: o.ff || 'sans', bold: !!(cell.r === 0 || o.bold), italic: !!o.italic, underline: !!o.underline };
    const cRuns = o.cellRuns && o.cellRuns[cell.r + ',' + cell.c];
    const wLines = layoutRichLines(ctx, rawCell, cRuns, baseSt, Math.max(22, colW[cell.c] - 16), true).lines;
    for (let i = 0; i < wLines.length; i++) {
      const wl = wLines[i];
      if (!wl.task) continue;
      const ly = rowY[cell.r] + 7 + wl.y;
      const boxX = colX[cell.c] + 8;
      if (lp.x >= boxX - 4 && lp.x <= boxX + fs * 1.25 && lp.y >= ly - 2 && lp.y <= ly + wl.lh) {
        const rawLines = rawCell.split('\n');
        const orig = rawLines[wl.lineIdx];
        if (orig !== undefined) {
          rawLines[wl.lineIdx] = wl.task.done ? orig.replace(/\[(x|X)\]/, '[ ]') : orig.replace(/\[ \]/, '[x]');
          o.cells[cell.r][cell.c] = rawLines.join('\n');
          commit(); draw();
          return true;
        }
      }
    }
    return false;
  }
  if (o.type === 'text' || o.type === 'note') {
    if (!o.t || !o.t.includes('[')) return false;
    const fs = getFS(o);
    const effW = o.w || (o.type === 'note' ? getNoteMaxW() : getTextMaxW());
    const padX = o.type === 'text' ? getTextPadX(effW) : getNotePadX(effW);
    const padY = o.type === 'text' ? 6 : 14;
    const maxW = Math.max(1, effW - padX * 2);
    const wLines = layoutRichLines(ctx, o.t, o.runs, getObjBaseRichStyle(o), maxW, true).lines;
    for (let i = 0; i < wLines.length; i++) {
      const wl = wLines[i];
      if (!wl.task) continue;
      const ly = o.y + padY + wl.y;
      const boxX = o.x + padX;
      if (lp.x >= boxX - 4 && lp.x <= boxX + fs * 1.25 && lp.y >= ly - 2 && lp.y <= ly + wl.lh) {
        const rawLines = o.t.split('\n');
        const orig = rawLines[wl.lineIdx];
        if (orig !== undefined) {
          rawLines[wl.lineIdx] = wl.task.done
            ? orig.replace(/\[(x|X)\]/, '[ ]')
            : orig.replace(/\[ \]/, '[x]');
          o.t = rawLines.join('\n');
          commit(); draw();
          return true;
        }
      }
    }
  }
  return false;
}

// Hit-test no badge de link clicável 🔗
function hitLinkBadge(o, p) {
  const url = extractUrl(o);
  if (!url) return null;
  const lp = toLocal(o, p);
  const b = objBox(o);
  const bx = b.x + b.w - 24 / cam.z, by = b.y + 4 / cam.z, sz = 20 / cam.z;
  if (lp.x >= bx && lp.x <= bx + sz && lp.y >= by && lp.y <= by + sz) return url;
  return null;
}

// ---------- Desenho ----------
function isColorVeryLight(hex) {
  if (!hex || hex[0] !== '#' || hex.length < 7) return true;
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return (r * 0.299 + g * 0.587 + b * 0.114) > 155;
}

function drawCheckboxGlyph(c, x, y, size, done, accent = '#3b82f6') {
  c.save();
  c.beginPath();
  c.roundRect(x, y, size, size, 4);
  if (done) {
    c.fillStyle = accent;
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(1.6, size * 0.13);
    c.beginPath();
    c.moveTo(x + size * 0.23, y + size * 0.52);
    c.lineTo(x + size * 0.43, y + size * 0.73);
    c.lineTo(x + size * 0.78, y + size * 0.28);
    c.stroke();
  } else {
    c.strokeStyle = '#a1a1aa';
    c.lineWidth = 1.6;
    c.stroke();
  }
  c.restore();
}

function drawRichLinesList(c, lines, x, y, w, align, defaultCol, forceStrike = false, baseFs = 18) {
  c.save();
  c.textBaseline = 'top';
  c.textAlign = 'left';
  lines.forEach(wl => {
    const ly = y + wl.y;
    const indent = wl.indentPx || 0;
    const textW = wl.width || 0;
    let tx = x;
    if (align === 'center') tx = x + (w - textW - indent) / 2;
    else if (align === 'right') tx = x + w - textW - indent;

    if (wl.task) {
      const boxSz = Math.max(13, baseFs * 0.82);
      drawCheckboxGlyph(c, tx, ly + (wl.lh - boxSz) / 2 - 1, boxSz, wl.task.done);
    }
    const isDoneLine = forceStrike || !!(wl.task && wl.task.done);
    let curX = tx + indent;
    for (const seg of wl.segs) {
      const segY = ly + Math.round((wl.maxFs - seg.fs) * 0.82);
      c.font = seg.font;
      const drawCol = (wl.task && wl.task.done) ? '#71717a' : (seg.color || defaultCol);
      c.fillStyle = drawCol;
      c.fillText(seg.text, curX, segY);
      if (seg.underline && seg.text && !isDoneLine) {
        c.strokeStyle = drawCol;
        c.lineWidth = Math.max(1, seg.fs * 0.075);
        c.beginPath();
        c.moveTo(curX, segY + seg.fs * 1.1);
        c.lineTo(curX + seg.w, segY + seg.fs * 1.1);
        c.stroke();
      }
      curX += seg.w;
    }
    if (isDoneLine && textW > 0) {
      c.strokeStyle = (wl.task && wl.task.done) ? '#71717a' : defaultCol;
      c.lineWidth = Math.max(1.1, wl.maxFs * 0.075);
      c.beginPath();
      c.moveTo(tx + indent, ly + wl.lh * 0.5);
      c.lineTo(tx + indent + textW, ly + wl.lh * 0.5);
      c.stroke();
    }
  });
  c.restore();
}

function drawSingleLineRich(c, text, runs, baseStyle, x, y, maxW = Infinity, vAlign = 'middle') {
  const str = String(text || '');
  if (!str) return;
  const baseFs = Math.max(8, Number(baseStyle && baseStyle.fs) || 15);
  const baseFf = (baseStyle && baseStyle.ff) || 'sans';
  const baseBold = !!(baseStyle && baseStyle.bold);
  const baseItalic = !!(baseStyle && baseStyle.italic);
  const baseUnderline = !!(baseStyle && baseStyle.underline);
  const baseCol = (baseStyle && baseStyle.color) || '#ffffff';
  const segs = buildFullSegments(str, runs);
  c.save();
  c.textAlign = 'left';
  if (maxW < Infinity) {
    c.beginPath();
    c.rect(x - 1, y - baseFs * 2, maxW + 2, baseFs * 4);
    c.clip();
  }
  let maxFs = baseFs;
  const prepared = segs.map(sg => {
    const fs = sg.fs || baseFs;
    if (fs > maxFs) maxFs = fs;
    const ff = sg.ff || baseFf;
    const b = sg.b !== undefined ? sg.b : baseBold;
    const it = sg.i !== undefined ? sg.i : baseItalic;
    const u = sg.u !== undefined ? sg.u : baseUnderline;
    const col = sg.c || baseCol;
    const font = `${it ? 'italic ' : ''}${b ? '700 ' : ''}${fs}px ${getFontCss(ff)}`;
    c.font = font;
    return { text: sg.text, fs, font, col, u, w: c.measureText(sg.text).width };
  });
  c.textBaseline = 'top';
  const topY = vAlign === 'bottom' ? (y - maxFs * 1.15) : (vAlign === 'middle' ? (y - maxFs * 0.62) : y);
  let curX = x;
  for (const p of prepared) {
    if (curX > x + maxW) break;
    const sy = topY + Math.round((maxFs - p.fs) * 0.82);
    c.font = p.font;
    c.fillStyle = p.col;
    c.fillText(p.text, curX, sy);
    if (p.u && p.w > 0) {
      c.strokeStyle = p.col;
      c.lineWidth = Math.max(1, p.fs * 0.075);
      c.beginPath();
      c.moveTo(curX, sy + p.fs * 1.1);
      c.lineTo(curX + p.w, sy + p.fs * 1.1);
      c.stroke();
    }
    curX += p.w;
  }
  c.restore();
}

function drawRichText(c, o, x, y, w, textColor) {
  if (!o.t || o === editing) return;
  const fs = getFS(o);
  const align = o.align || 'left';
  const baseSt = {
    fs,
    ff: o.ff || 'sans',
    bold: !!o.bold,
    italic: !!o.italic,
    underline: !!o.underline,
    color: textColor
  };
  const lay = layoutRichLines(c, o.t, o.runs, baseSt, Math.max(1, w), true);
  drawRichLinesList(c, lay.lines, x, y, Math.max(1, w), align, textColor, false, fs);
}

function traceArrowHeadPath(c, tip, ang, headLen) {
  const wing = 0.37;
  c.beginPath();
  c.moveTo(tip.x, tip.y);
  c.lineTo(tip.x - headLen * Math.cos(ang - wing), tip.y - headLen * Math.sin(ang - wing));
  c.lineTo(tip.x - headLen * Math.cos(ang + wing), tip.y - headLen * Math.sin(ang + wing));
  c.closePath();
}

function drawArrowHead(c, tip, ang, headLen, col) {
  c.fillStyle = col;
  traceArrowHeadPath(c, tip, ang, headLen);
  c.fill();
}

function drawCalcToExportCanvas(c, o) {
  const w = o.w || 276, h = o.h || 386;
  const bg = o.bgCol || '#181820', btnCol = o.btnCol || '#272734', numCol = o.numCol || '#f4f4f5';
  c.save();
  c.fillStyle = bg;
  c.strokeStyle = 'rgba(255,255,255,.22)';
  c.lineWidth = 1.5;
  c.beginPath(); c.roundRect(o.x, o.y, w, h, 16); c.fill(); c.stroke();
  c.fillStyle = 'rgba(0,0,0,.32)';
  c.beginPath(); c.roundRect(o.x + 12, o.y + 38, w - 24, 62, 10); c.fill();
  c.fillStyle = numCol;
  c.font = '700 20px "Segoe UI", sans-serif';
  c.textAlign = 'right';
  c.textBaseline = 'middle';
  c.fillText('0', o.x + w - 22, o.y + 72);
  c.fillStyle = btnCol;
  const gx = o.x + 12, gy = o.y + 112, gw = (w - 24 - 18) / 4, gh = (h - 124 - 24) / 5;
  for (let r = 0; r < 5; r++) {
    for (let ci = 0; ci < 4; ci++) {
      c.beginPath();
      c.roundRect(gx + ci * (gw + 6), gy + r * (gh + 6), gw, gh, 7);
      c.fill();
    }
  }
  c.restore();
}

function drawObj(c, o) {
  if (o.type === 'kanban') {
    if (c === ctx || o.kbClosed) return;
    if (typeof drawKanbanToExportCanvas === 'function') drawKanbanToExportCanvas(c, o);
    return;
  }
  if (o.type === 'calc') {
    if (c === ctx || o.calcClosed) return;
    drawCalcToExportCanvas(c, o);
    return;
  }
  c.save();
  c.lineJoin = c.lineCap = 'round';

  if (o.rot && !['arrow','pen','highlighter'].includes(o.type)) {
    const ctr = objCenter(o);
    c.translate(ctr.x, ctr.y);
    c.rotate(o.rot);
    c.translate(-ctr.x, -ctr.y);
  }

  if (o.type === 'frame') {
    const col = o.c || '#52525b';
    const bCol = o.bc || col;
    const fm = o.fillMode || 'soft';
    c.beginPath();
    c.roundRect(o.x, o.y, o.w, o.h, 10);
    if (fm !== 'none') {
      c.fillStyle = col;
      c.globalAlpha = fm === 'solid' ? 0.22 : 0.05;
      c.fill();
      c.globalAlpha = 1;
    }
    c.strokeStyle = bCol;
    c.lineWidth = o.s || 2;
    c.setLineDash([8, 5]);
    c.stroke();
    c.setLineDash([]);
    // Título da seção acima do canto superior esquerdo
    if (o !== editing) {
      const title = o.t || 'Seção';
      const fs = o.fs || 15;
      const tCol = o.tc || (col === '#ffffff' ? '#d4d4d8' : col);
      const shiftedRuns = (Array.isArray(o.runs) && o.runs.length)
        ? o.runs.map(r => ({ ...r, s: (r.s || 0) + 2, e: (r.e || 0) + 2 }))
        : undefined;
      drawSingleLineRich(c, '⊞ ' + title, shiftedRuns, {
        fs, ff: o.ff || 'sans', bold: o.bold !== false, italic: !!o.italic, underline: !!o.underline, color: tCol
      }, o.x + 4, o.y - 4, Infinity, 'bottom');
    }
  } else if (o.type === 'note') {
    const col = o.c || '#fef08a';
    const bCol = o.bc || (isColorVeryLight(col) ? '#eab308' : '#ffffff');
    const bw = o.s !== undefined ? o.s : 3;
    const rad = Math.min(22, o.w * 0.16, o.h * 0.16);
    c.fillStyle = col;
    c.shadowColor = 'rgba(0,0,0,.65)';
    c.shadowBlur = 12;
    c.beginPath();
    c.roundRect(o.x, o.y, o.w, o.h, rad);
    c.fill();
    c.shadowBlur = 0;
    if (bw > 0) {
      c.strokeStyle = bCol;
      c.lineWidth = bw;
      c.stroke();
    }
    const noteTxtCol = o.tc || (isColorVeryLight(col) ? '#111111' : '#ffffff');
    const nPadX = getNotePadX(o.w);
    c.save();
    c.beginPath();
    c.roundRect(o.x, o.y, o.w, o.h, rad);
    c.clip();
    drawRichText(c, o, o.x + nPadX, o.y + 14, Math.max(1, o.w - nPadX * 2), noteTxtCol);
    c.restore();
  } else if (o.type === 'table') {
    const col = o.c || '#38bdf8';
    const bgCol = o.bg || '#141419';
    const bw = o.s !== undefined ? o.s : 2;
    const fs = o.fs || 15;
    const { colX, colW, rowY, rowH } = getTableLayout(o);

    c.shadowColor = 'rgba(0,0,0,.65)';
    c.shadowBlur = 12;
    c.fillStyle = bgCol;
    c.beginPath();
    c.roundRect(o.x, o.y, o.w, o.h, 10);
    c.fill();
    c.shadowBlur = 0;

    // Clipa células e linhas internas aos cantos arredondados da tabela
    c.save();
    c.beginPath();
    c.roundRect(o.x, o.y, o.w, o.h, 10);
    c.clip();

    // Fundo individual por coluna, linha ou célula (cores 100% sólidas, sem misturar com a borda)
    const baseLight = isColorVeryLight(bgCol);
    for (let r = 0; r < o.rows; r++) {
      for (let ci = 0; ci < o.cols; ci++) {
        const ck = r + ',' + ci;
        const customBg = (o.cellColors && o.cellColors[ck]) || (o.rowColors && o.rowColors[r]) || (o.colColors && o.colColors[ci]);
        if (customBg) {
          c.fillStyle = customBg;
          c.fillRect(colX[ci], rowY[r], colW[ci], rowH[r]);
        } else if (r === 0) {
          c.fillStyle = baseLight ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.07)';
          c.fillRect(colX[ci], rowY[r], colW[ci], rowH[r]);
        }
      }
    }

    // Texto de cada célula com contraste automático ou cor da escrita personalizada
    for (let r = 0; r < o.rows; r++) {
      for (let ci = 0; ci < o.cols; ci++) {
        if (o === editing && o._cell && o._cell.r === r && o._cell.c === ci) continue;
        const val = o.cells[r][ci];
        if (!val) continue;
        const txtColor = getEffectiveCellTextColor(o, r, ci);
        c.save();
        c.beginPath();
        c.rect(colX[ci] + 3, rowY[r] + 2, Math.max(4, colW[ci] - 6), Math.max(4, rowH[r] - 4));
        c.clip();
        const cellProxy = {
          t: val, fs, ff: o.ff, bold: r === 0 ? true : !!o.bold, italic: !!o.italic, underline: !!o.underline,
          align: getEffectiveCellAlign(o, r, ci),
          runs: o.cellRuns && o.cellRuns[r + ',' + ci]
        };
        drawRichText(c, cellProxy, colX[ci] + 8, rowY[r] + 7, Math.max(20, colW[ci] - 16), txtColor);
        c.restore();
      }
    }

    // Indicador discreto nas células que recebem resultado automático de cálculos
    if (Array.isArray(o.calcRules) && o.calcRules.length) {
      o.calcRules.forEach(rl => {
        if (rl.targetMode === 'panel' || rl.tr < 0 || rl.tc < 0 || rl.tr >= o.rows || rl.tc >= o.cols) return;
        const bx = colX[rl.tc] + colW[rl.tc] - 14, by = rowY[rl.tr] + 3;
        c.fillStyle = '#3b82f6';
        c.font = '700 10px "Segoe UI", sans-serif';
        c.textBaseline = 'top';
        c.fillText('ƒ', bx, by);
      });
    }

    // Linhas internas da grade 100% opacas e na cor exata da borda
    if (bw > 0) {
      c.strokeStyle = col;
      c.globalAlpha = 1;
      c.lineWidth = bw;
      c.lineCap = 'butt';
      c.beginPath();
      for (let r = 1; r < o.rows; r++) {
        c.moveTo(o.x, rowY[r]);
        c.lineTo(o.x + o.w, rowY[r]);
      }
      for (let ci = 1; ci < o.cols; ci++) {
        c.moveTo(colX[ci], o.y);
        c.lineTo(colX[ci], o.y + o.h);
      }
      c.stroke();
    }
    c.restore();

    if (bw > 0) {
      c.strokeStyle = col;
      c.globalAlpha = 1;
      c.lineWidth = bw;
      c.beginPath();
      c.roundRect(o.x, o.y, o.w, o.h, 10);
      c.stroke();
    }
  } else if (o.type === 'checklist') {
    const isScreen = (c === ctx);
    const lay = getChecklistLayout(o);
    const accent = o.c || '#38bdf8';
    const cardBg = o.bg || '#181820';
    const isLight = isColorVeryLight(cardBg);
    const hdrBg = o.hc || mixHexColors(cardBg, isLight ? '#000000' : '#ffffff', 0.08);
    const hdrLight = isColorVeryLight(hdrBg);
    const bw = o.s !== undefined ? o.s : 1.8;
    const allDone = lay.total > 0 && lay.doneCount === lay.total;
    const hdrTextMain = o.tc || (hdrLight ? '#111827' : '#f4f4f5');
    const textMain = o.tc || (isLight ? '#111827' : '#f4f4f5');
    const textMuted = isLight ? '#64748b' : '#71717a';
    const iconCol = hexColorDist(accent, hdrBg) < 48 ? (hdrLight ? '#2563eb' : '#38bdf8') : accent;
    const barCol = allDone ? '#22c55e' : (hexColorDist(accent, cardBg) < 44 ? (isLight ? '#2563eb' : '#38bdf8') : accent);
    const baseChkCol = hexColorDist(accent, cardBg) < 44 ? (isLight ? '#2563eb' : '#38bdf8') : accent;
    const hov = (isScreen && hoverChecklist && hoverChecklist.id === o.id) ? hoverChecklist : null;
    const isReordering = isScreen && drag && drag.mode === 'clReorder' && drag.o === o;
    const showActiveTaskOutline = isScreen && sel.size === 1 && sel.has(o.id) && checklistColorTarget === 'task' && checklistTaskSelection !== 'all'
      && (($('ctxPopColors') && $('ctxPopColors').classList.contains('open')) || ($('stylePopover') && $('stylePopover').classList.contains('open')));
    const activeTaskIdx = showActiveTaskOutline ? (parseInt(checklistTaskSelection, 10) || 0) : -1;

    c.shadowColor = 'rgba(0,0,0,.55)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 4;
    c.fillStyle = cardBg;
    c.beginPath();
    c.roundRect(o.x, o.y, o.w, o.h, 14);
    c.fill();
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;

    c.save();
    c.beginPath();
    c.roundRect(o.x, o.y, o.w, o.h, 14);
    c.clip();

    // Cabeçalho personalizável (nunca fica verde ao concluir 100%)
    c.save();
    c.fillStyle = hdrBg;
    c.globalAlpha = 1;
    c.fillRect(o.x, o.y, o.w, lay.headerH);
    c.restore();

    c.strokeStyle = hdrLight ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.09)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(o.x, o.y + lay.headerH);
    c.lineTo(o.x + o.w, o.y + lay.headerH);
    c.stroke();

    // Ícone vetorial limpo no cabeçalho (sem ficar verde no 100%)
    const icoSz = 16;
    const icoX = o.x + 14;
    const icoY = lay.titleRect.y + (lay.titleRect.h - icoSz) / 2;
    c.fillStyle = iconCol;
    c.beginPath();
    c.roundRect(icoX, icoY, icoSz, icoSz, 4.5);
    c.fill();
    c.strokeStyle = isColorVeryLight(iconCol) ? '#09090b' : '#ffffff';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(icoX + 3.8, icoY + 8.3);
    c.lineTo(icoX + 6.9, icoY + 11.4);
    c.lineTo(icoX + 12.2, icoY + 4.8);
    c.stroke();

    // Título
    if (!(o === editing && o._clTarget && o._clTarget.kind === 'title')) {
      const titleFs = Math.max(13, Math.round(lay.fs * 0.96));
      const titleTxt = o.title || 'Checklist';
      drawSingleLineRich(c, titleTxt, o.titleRuns, {
        fs: titleFs, ff: o.ff || 'sans', bold: true, italic: !!o.italic, underline: !!o.underline, color: hdrTextMain
      }, lay.titleRect.x, lay.titleRect.y + lay.titleRect.h / 2, lay.titleRect.w, 'middle');
    }

    // Badge pílula de progresso (ESTE FICA VERDE EM 100%)
    const progTxt = allDone ? '✓ 100%' : `${lay.doneCount}/${lay.total}`;
    c.font = '700 11px "Segoe UI", system-ui, sans-serif';
    const badgeW = Math.max(38, Math.ceil(c.measureText(progTxt).width) + 14);
    const badgeH = 20;
    const badgeX = o.x + o.w - badgeW - 12;
    const badgeY = lay.titleRect.y + (lay.titleRect.h - badgeH) / 2;
    c.save();
    c.fillStyle = allDone ? '#22c55e' : iconCol;
    c.globalAlpha = allDone ? 0.24 : (hdrLight ? 0.14 : 0.18);
    c.beginPath();
    c.roundRect(badgeX, badgeY, badgeW, badgeH, 10);
    c.fill();
    c.restore();
    c.fillStyle = allDone ? (hdrLight ? '#15803d' : '#4ade80') : (hdrLight ? hdrTextMain : iconCol);
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.fillText(progTxt, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
    c.textAlign = 'left';

    // Barra/linha de progresso entre o nome e a primeira tarefa (ESTA FICA VERDE EM 100%)
    c.fillStyle = hdrLight ? 'rgba(0,0,0,.11)' : 'rgba(255,255,255,.11)';
    c.beginPath();
    c.roundRect(lay.progRect.x, lay.progRect.y, lay.progRect.w, lay.progRect.h, 3);
    c.fill();
    if (lay.total > 0 && lay.doneCount > 0) {
      const fillW = Math.max(lay.progRect.h, lay.progRect.w * (lay.doneCount / lay.total));
      c.fillStyle = barCol;
      c.beginPath();
      c.roundRect(lay.progRect.x, lay.progRect.y, fillW, lay.progRect.h, 3);
      c.fill();
    }

    // Linhas das tarefas (com suporte a cor individual de cada tarefa)
    c.font = fontStr(o, lay.fs);
    c.textBaseline = 'top';
    lay.rows.forEach(row => {
      const it = row.item || { t: '', done: false };
      const rowHover = !!(hov && hov.idx === row.idx);
      const rowDragging = isReordering && drag.fromIdx === row.idx;
      const customTaskBg = it.bg || '';
      const rowLight = customTaskBg ? isColorVeryLight(customTaskBg) : isLight;
      const rowTextMain = it.tc || (customTaskBg ? (rowLight ? '#111827' : '#f4f4f5') : textMain);
      const rowTextMuted = rowLight ? '#64748b' : '#9ca3af';

      c.save();
      if (rowDragging) c.globalAlpha = 0.42;

      if (customTaskBg) {
        c.save();
        c.fillStyle = customTaskBg;
        c.beginPath();
        c.roundRect(o.x + 8, row.y + 1, o.w - 16, Math.max(10, row.h - 2), 8);
        c.fill();
        c.restore();
      }

      if (rowHover || rowDragging) {
        c.save();
        c.fillStyle = rowLight ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.06)';
        c.beginPath();
        c.roundRect(o.x + 8, row.y + 1, o.w - 16, Math.max(10, row.h - 2), 8);
        c.fill();
        c.restore();
      }

      if (activeTaskIdx === row.idx) {
        c.save();
        c.strokeStyle = '#3b82f6';
        c.lineWidth = 1.4;
        c.setLineDash([4, 3]);
        c.beginPath();
        c.roundRect(o.x + 8, row.y + 1, o.w - 16, Math.max(10, row.h - 2), 8);
        c.stroke();
        c.restore();
      }

      if (rowHover && !o.locked) {
        // Grip ⋮⋮
        c.fillStyle = (hov.kind === 'grip') ? rowTextMain : rowTextMuted;
        const gx0 = row.gripRect.x + 4, gyMid = row.gripRect.y + row.gripRect.h / 2;
        for (let r = -1; r <= 1; r++) {
          for (let colI = 0; colI < 2; colI++) {
            c.beginPath();
            c.arc(gx0 + colI * 4.2, gyMid + r * 4.2, 1.15, 0, Math.PI * 2);
            c.fill();
          }
        }
        // Botão × de excluir
        const delHover = hov.kind === 'del';
        const dx = row.delRect.x, dy = row.delRect.y, dw = row.delRect.w;
        if (delHover) {
          c.fillStyle = 'rgba(239,68,68,.2)';
          c.beginPath();
          c.roundRect(dx, dy, dw, dw, 6);
          c.fill();
        }
        c.strokeStyle = delHover ? '#ef4444' : rowTextMuted;
        c.lineWidth = 1.7;
        const cx = dx + dw / 2, cy = dy + dw / 2;
        c.beginPath();
        c.moveTo(cx - 4, cy - 4); c.lineTo(cx + 4, cy + 4);
        c.moveTo(cx + 4, cy - 4); c.lineTo(cx - 4, cy + 4);
        c.stroke();
      }

      // Checkbox moderna (sem ficar verde automaticamente no 100%)
      const cd = row.chkDraw;
      const chkHover = rowHover && hov.kind === 'chk';
      const taskChkFill = it.tc || (hexColorDist(baseChkCol, customTaskBg || cardBg) < 42 ? (rowLight ? '#2563eb' : '#38bdf8') : baseChkCol);
      c.save();
      c.beginPath();
      c.roundRect(cd.x, cd.y, cd.w, cd.h, 5);
      if (it.done) {
        c.fillStyle = taskChkFill;
        c.fill();
        c.strokeStyle = isColorVeryLight(taskChkFill) ? '#09090b' : '#ffffff';
        c.lineWidth = Math.max(1.8, cd.w * 0.13);
        c.beginPath();
        c.moveTo(cd.x + cd.w * 0.24, cd.y + cd.h * 0.52);
        c.lineTo(cd.x + cd.w * 0.44, cd.y + cd.h * 0.72);
        c.lineTo(cd.x + cd.w * 0.78, cd.y + cd.h * 0.30);
        c.stroke();
      } else {
        c.fillStyle = chkHover
          ? (rowLight ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.10)')
          : (rowLight ? 'rgba(0,0,0,.04)' : 'rgba(255,255,255,.04)');
        c.fill();
        c.strokeStyle = chkHover ? taskChkFill : (rowLight ? '#64748b' : '#71717a');
        c.lineWidth = 1.65;
        c.stroke();
      }
      c.restore();

      // Texto com quebra de linha e suporte a Rich Text por trecho
      if (!(o === editing && o._clTarget && o._clTarget.kind === 'item' && o._clTarget.idx === row.idx)) {
        const itemCol = it.done ? (it.tc ? it.tc : rowTextMuted) : rowTextMain;
        c.save();
        if (it.done) c.globalAlpha *= 0.68;
        const itemRichLay = layoutRichLines(c, it.t || '', it.runs, {
          fs: lay.fs, ff: o.ff || 'sans', bold: !!o.bold, italic: !!o.italic, underline: !!o.underline, color: itemCol
        }, row.textRect.w, false);
        drawRichLinesList(c, itemRichLay.lines, row.textRect.x, row.textRect.y, row.textRect.w, 'left', itemCol, !!it.done, lay.fs);
        c.restore();
      }
      c.restore();
    });

    // Linha indicadora durante arraste de reordenação
    if (isReordering) {
      const insY = drag.toIdx < lay.rows.length
        ? (lay.rows[drag.toIdx].y - 1.5)
        : (lay.rows.length ? lay.rows[lay.rows.length - 1].y + lay.rows[lay.rows.length - 1].h + 1.5 : o.y + lay.headerH + 6);
      c.strokeStyle = baseChkCol;
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(o.x + 14, insY);
      c.lineTo(o.x + o.w - 14, insY);
      c.stroke();
      c.fillStyle = baseChkCol;
      c.beginPath();
      c.arc(o.x + 14, insY, 3.6, 0, Math.PI * 2);
      c.fill();
    }

    // Rodapé interativo (Botão + Adicionar tarefa somente Preto ou Branco)
    if (isScreen && !o.locked) {
      const ar = lay.addRect;
      const addHover = !!(hov && hov.kind === 'add');
      const isEditingAdd = o === editing && o._clTarget && o._clTarget.kind === 'add';
      const btnWhite = o.addBtnMode === 'white';
      c.save();
      c.beginPath();
      c.roundRect(ar.x, ar.y, ar.w, ar.h, 8);
      c.fillStyle = btnWhite
        ? (addHover || isEditingAdd ? '#e4e4e7' : '#ffffff')
        : (addHover || isEditingAdd ? '#23232b' : '#09090b');
      c.fill();
      c.strokeStyle = btnWhite
        ? (addHover || isEditingAdd ? '#52525b' : 'rgba(0,0,0,.28)')
        : (addHover || isEditingAdd ? '#a1a1aa' : 'rgba(255,255,255,.24)');
      if (!addHover && !isEditingAdd) c.setLineDash([4, 3]);
      c.lineWidth = 1.25;
      c.stroke();
      c.setLineDash([]);
      if (!isEditingAdd) {
        c.font = `600 ${Math.max(12, Math.round(lay.fs * 0.86))}px ${getFontCss(o.ff)}`;
        c.fillStyle = btnWhite ? '#09090b' : '#f4f4f5';
        c.textBaseline = 'middle';
        c.textAlign = 'left';
        c.fillText('+ Adicionar tarefa', ar.x + 10, ar.y + ar.h / 2 + 0.5);
      }
      c.restore();

      if (lay.clearRect) {
        const cr = lay.clearRect;
        const clrHover = !!(hov && hov.kind === 'clear');
        c.save();
        c.beginPath();
        c.roundRect(cr.x, cr.y, cr.w, cr.h, 7);
        c.fillStyle = clrHover ? 'rgba(239,68,68,.18)' : (isLight ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.06)');
        c.fill();
        c.font = '600 11.5px "Segoe UI", system-ui, sans-serif';
        c.fillStyle = clrHover ? '#ef4444' : textMuted;
        c.textBaseline = 'middle';
        c.textAlign = 'center';
        c.fillText('Limpar feitos', cr.x + cr.w / 2, cr.y + cr.h / 2 + 0.5);
        c.restore();
      }
    }

    c.restore();

    if (bw > 0) {
      c.strokeStyle = accent;
      c.lineWidth = bw;
      c.beginPath();
      c.roundRect(o.x, o.y, o.w, o.h, 14);
      c.stroke();
    }
  } else if (isShape(o)) {
    const col = o.c || '#38bdf8';
    const bCol = o.bc || col;
    const fm = o.fillMode || 'soft';
    traceShapePath(c, o.type, o.x, o.y, o.w, o.h);
    if (fm !== 'none') {
      c.fillStyle = col;
      c.globalAlpha = fm === 'solid' ? 1 : 0.16;
      c.fill();
      c.globalAlpha = 1;
      if (o.type === 'prism') {
        c.save();
        c.beginPath();
        c.moveTo(o.x + 0.34 * o.w, o.y + 0.22 * o.h);
        c.lineTo(o.x + 0.66 * o.w, o.y + 0.02 * o.h);
        c.lineTo(o.x + 0.98 * o.w, o.y + 0.78 * o.h);
        c.lineTo(o.x + 0.66 * o.w, o.y + 0.98 * o.h);
        c.closePath();
        c.fillStyle = fm === 'solid' ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.12)';
        c.fill();
        c.restore();
        traceShapePath(c, o.type, o.x, o.y, o.w, o.h);
      }
    }
    const sw = o.s !== undefined ? o.s : 3;
    if (sw > 0) {
      c.lineJoin = 'round';
      c.strokeStyle = bCol;
      c.lineWidth = sw;
      c.stroke();
      if (o.type === 'prism') {
        c.beginPath();
        c.moveTo(o.x + 0.34 * o.w, o.y + 0.22 * o.h);
        c.lineTo(o.x + 0.66 * o.w, o.y + 0.98 * o.h);
        c.stroke();
      }
    }
    const txtCol = o.tc || ((fm === 'solid' && isColorVeryLight(col)) ? '#111111' : '#f4f4f5');
    drawRichText(c, o, o.x + 12, o.y + 12, o.w - 24, txtCol);
  } else if (o.type === 'text') {
    const b = objBox(o);
    const tCol = o.tc || o.c || '#ffffff';
    if (o.textBg) {
      c.fillStyle = 'rgba(24,24,30,.9)';
      c.strokeStyle = tCol;
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(b.x, b.y, b.w, b.h, 6);
      c.fill();
      c.stroke();
    }
    if (o !== editing) {
      const tPadX = getTextPadX(b.w);
      c.save();
      c.beginPath();
      c.rect(b.x, b.y, b.w, b.h);
      c.clip();
      drawRichText(c, o, b.x + tPadX, b.y + 6, Math.max(1, b.w - tPadX * 2), tCol);
      c.restore();
    }
  } else if (o.type === 'pen' || o.type === 'highlighter') {
    const isHL = o.type === 'highlighter';
    c.strokeStyle = o.c || (isHL ? '#fef08a' : '#ffffff');
    c.lineWidth = isHL ? Math.max(18, (o.s || 3) * 4.5) : (o.s || 3);
    if (isHL) c.globalAlpha = 0.36;
    c.beginPath();
    o.p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]));
    if (o.p.length === 1) c.lineTo(o.p[0][0] + 0.1, o.p[0][1]);
    c.stroke();
  } else if (o.type === 'arrow') {
    const g = arrowGeom(o);
    if ((g.objA && (g.objA.kbClosed || g.objA.calcClosed)) || (g.objB && (g.objB.kbClosed || g.objB.calcClosed))) {
      c.restore();
      return;
    }
    const { a, b } = g;
    const sw = o.s || 3;
    const col = o.c || '#ffffff';
    const bw = Math.max(0, Number(o.bw) || 0);
    const bCol = o.bc || '#000000';
    const fm = o.fixed ? 'solid' : (o.fillMode || 'solid');
    const heads = o.heads || 'end';
    const hasStart = heads === 'start' || heads === 'both';
    const hasEnd = heads === 'end' || heads === 'both';
    const headLen = getArrowHeadSize(o);
    const dist = Math.hypot(b.x - a.x, b.y - a.y);

    let angEnd, angStart;
    if (g.curved) {
      const nearEnd = bezierPt(a, g.cp1, g.cp2, b, 0.94);
      angEnd = Math.atan2(b.y - nearEnd.y, b.x - nearEnd.x);
      const nearStart = bezierPt(a, g.cp1, g.cp2, b, 0.06);
      angStart = Math.atan2(a.y - nearStart.y, a.x - nearStart.x);
    } else {
      angEnd = Math.atan2(b.y - a.y, b.x - a.x);
      angStart = Math.atan2(a.y - b.y, a.x - b.x);
    }

    const ls = o.lineStyle || 'solid';
    const applyDash = wRef => {
      if (ls === 'dashed') c.setLineDash([wRef * 3.5 + 4, wRef * 2 + 3]);
      else if (ls === 'dotted') c.setLineDash([Math.max(1.5, wRef * 0.6), wRef * 2.2 + 3]);
      else c.setLineDash([]);
    };

    if (fm === 'none' || fm === 'soft') {
      // Linha / Seta Vazada ('none') ou Suave ('soft', mesmo preenchimento suave 0.16 + contorno 100% opaco das Formas)
      const isSoft = fm === 'soft';
      const wireCol = o.bc || col;
      const wireW = Math.max(1.6, bw > 0 ? bw : Math.min(3.4, sw * 0.34 + 0.9));
      const rHollow = Math.max(3.4, sw * 0.62 + 1.2);
      const pullH = dist > headLen * 1.6 ? Math.min(dist * 0.45, headLen * Math.cos(0.37)) : 0;
      const hStart = hasStart ? { x: a.x - Math.cos(angStart) * pullH, y: a.y - Math.sin(angStart) * pullH } : a;
      const hEnd = hasEnd ? { x: b.x - Math.cos(angEnd) * pullH, y: b.y - Math.sin(angEnd) * pullH } : b;

      c.save();
      c.lineJoin = 'round';
      c.lineCap = 'round';

      const segLen = Math.hypot(hEnd.x - hStart.x, hEnd.y - hStart.y);
      const traceTube = closeEnds => {
        c.beginPath();
        if (!g.curved) {
          const ang = Math.atan2(hEnd.y - hStart.y, hEnd.x - hStart.x);
          const nx = -Math.sin(ang) * rHollow, ny = Math.cos(ang) * rHollow;
          if (hasStart) {
            if (closeEnds) {
              c.moveTo(hStart.x + nx, hStart.y + ny);
              c.lineTo(hStart.x - nx, hStart.y - ny);
            } else {
              c.moveTo(hStart.x - nx, hStart.y - ny);
            }
          } else {
            c.arc(hStart.x, hStart.y, rHollow, ang + Math.PI / 2, ang + (3 * Math.PI) / 2, false);
          }
          c.lineTo(hEnd.x - nx, hEnd.y - ny);
          if (!hasEnd) {
            c.arc(hEnd.x, hEnd.y, rHollow, ang - Math.PI / 2, ang + Math.PI / 2, false);
          } else if (closeEnds) {
            c.lineTo(hEnd.x + nx, hEnd.y + ny);
          } else {
            c.moveTo(hEnd.x + nx, hEnd.y + ny);
          }
          c.lineTo(hStart.x + nx, hStart.y + ny);
          if (closeEnds || (!hasStart && !hasEnd)) c.closePath();
        } else {
          const N = 28;
          const upper = [], lower = [];
          const t0 = hasStart ? Math.min(0.35, pullH / Math.max(1, dist)) : 0;
          const t1 = hasEnd ? Math.max(0.65, 1 - pullH / Math.max(1, dist)) : 1;
          let firstAng = 0, lastAng = 0;
          for (let i = 0; i <= N; i++) {
            const t = t0 + (t1 - t0) * (i / N);
            const pt = bezierPt(a, g.cp1, g.cp2, b, t);
            const dt = 0.004;
            const pPrev = bezierPt(a, g.cp1, g.cp2, b, Math.max(0, t - dt));
            const pNext = bezierPt(a, g.cp1, g.cp2, b, Math.min(1, t + dt));
            const tang = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x);
            if (i === 0) firstAng = tang;
            if (i === N) lastAng = tang;
            const nx = -Math.sin(tang) * rHollow, ny = Math.cos(tang) * rHollow;
            upper.push({ x: pt.x + nx, y: pt.y + ny });
            lower.push({ x: pt.x - nx, y: pt.y - ny });
          }
          if (!hasStart) {
            c.arc(upper[0].x - (-Math.sin(firstAng) * rHollow), upper[0].y - (Math.cos(firstAng) * rHollow), rHollow, firstAng + Math.PI / 2, firstAng + (3 * Math.PI) / 2, false);
          } else if (closeEnds) {
            c.moveTo(upper[0].x, upper[0].y);
            c.lineTo(lower[0].x, lower[0].y);
          } else {
            c.moveTo(lower[0].x, lower[0].y);
          }
          for (let i = 1; i <= N; i++) c.lineTo(lower[i].x, lower[i].y);
          if (!hasEnd) {
            c.arc(lower[N].x + (-Math.sin(lastAng) * rHollow), lower[N].y + (Math.cos(lastAng) * rHollow), rHollow, lastAng - Math.PI / 2, lastAng + Math.PI / 2, false);
          } else if (closeEnds) {
            c.lineTo(upper[N].x, upper[N].y);
          } else {
            c.moveTo(upper[N].x, upper[N].y);
          }
          for (let i = N - 1; i >= 0; i--) c.lineTo(upper[i].x, upper[i].y);
          if (closeEnds || (!hasStart && !hasEnd)) c.closePath();
        }
      };

      if (isSoft) {
        c.fillStyle = col;
        c.globalAlpha = 0.16;
        if (segLen > 0.5) {
          traceTube(true);
          c.fill();
        }
        if (hasEnd) { traceArrowHeadPath(c, b, angEnd, headLen); c.closePath(); c.fill(); }
        if (hasStart) { traceArrowHeadPath(c, a, angStart, headLen); c.closePath(); c.fill(); }
        c.globalAlpha = 1;
      }

      c.strokeStyle = wireCol;
      c.lineWidth = wireW;
      applyDash(wireW);
      if (segLen > 0.5) {
        traceTube(false);
        c.stroke();
      }
      c.setLineDash([]);
      if (hasEnd) { traceArrowHeadPath(c, b, angEnd, headLen); c.stroke(); }
      if (hasStart) { traceArrowHeadPath(c, a, angStart, headLen); c.stroke(); }
      c.restore();
    } else {
      const pull = dist > headLen * 1.5 ? Math.min(dist * 0.45, headLen * 0.75) : 0;
      const lineStart = hasStart ? { x: a.x - Math.cos(angStart) * pull, y: a.y - Math.sin(angStart) * pull } : a;
      const lineEnd = hasEnd ? { x: b.x - Math.cos(angEnd) * pull, y: b.y - Math.sin(angEnd) * pull } : b;
      const traceShaft = () => {
        c.beginPath();
        c.moveTo(lineStart.x, lineStart.y);
        if (g.curved) c.bezierCurveTo(g.cp1.x, g.cp1.y, g.cp2.x, g.cp2.y, lineEnd.x, lineEnd.y);
        else c.lineTo(lineEnd.x, lineEnd.y);
      };

      c.save();

      if (bw > 0) {
        c.strokeStyle = bCol;
        c.lineWidth = sw + bw * 2;
        c.lineJoin = 'round';
        c.lineCap = (ls === 'dotted' || o.fixed) ? 'round' : ((hasStart || hasEnd) ? 'butt' : 'round');
        applyDash(sw);
        traceShaft();
        c.stroke();
        c.setLineDash([]);
        const drawHeadBorder = (tip, ang) => {
          traceArrowHeadPath(c, tip, ang, headLen);
          c.lineJoin = 'round';
          c.lineWidth = bw * 2;
          c.strokeStyle = bCol;
          c.stroke();
          c.fillStyle = bCol;
          c.fill();
        };
        if (hasEnd) drawHeadBorder(b, angEnd);
        if (hasStart) drawHeadBorder(a, angStart);
      }

      c.strokeStyle = col;
      c.lineWidth = sw;
      c.lineJoin = 'round';
      c.lineCap = (ls === 'dotted' || o.fixed) ? 'round' : ((hasStart || hasEnd) ? 'butt' : 'round');
      applyDash(sw);
      traceShaft();
      c.stroke();
      c.setLineDash([]);

      if (hasEnd) drawArrowHead(c, b, angEnd, headLen, col);
      if (hasStart) drawArrowHead(c, a, angStart, headLen, col);
      c.restore();
    }
  } else if (o.type === 'image') {
    let im = imgCache[o.id];
    if (!im || im._wbSrc !== o.src) {
      im = new Image();
      im._wbSrc = o.src;
      im.onload = draw;
      im.src = o.src;
      imgCache[o.id] = im;
    }
    if (im.complete && im.naturalWidth) {
      const isScreen = (c === ctx);
      const dpr = devicePixelRatio || 1;
      const cr = hasCrop(o) ? getCrop(o) : null;
      const cropVisW = cr ? Math.max(0.02, 1 - cr.l - cr.r) : 1;
      const cropVisH = cr ? Math.max(0.02, 1 - cr.t - cr.b) : 1;
      const drawnFullPxW = (Math.abs(o.w) / cropVisW) * cam.z * dpr;
      const drawnFullPxH = (Math.abs(o.h) / cropVisH) * cam.z * dpr;
      const srcImg = isScreen ? getBestMipSource(im, drawnFullPxW, drawnFullPxH) : im;
      const sNatW = srcImg.naturalWidth || srcImg.width;
      const sNatH = srcImg.naturalHeight || srcImg.height;
      if (cr) {
        const sx = cr.l * sNatW, sy = cr.t * sNatH;
        const sw = Math.max(1, (1 - cr.l - cr.r) * sNatW);
        const sh = Math.max(1, (1 - cr.t - cr.b) * sNatH);
        c.drawImage(srcImg, sx, sy, sw, sh, o.x, o.y, o.w, o.h);
      } else {
        c.drawImage(srcImg, o.x, o.y, o.w, o.h);
      }
    }
  }

  // Badge de link clicável 🔗 se o objeto possuir URL
  if (!['arrow','pen','highlighter'].includes(o.type) && extractUrl(o)) {
    const b = objBox(o);
    const effZ = (c === ctx) ? cam.z : 1;
    const sz = 18 / effZ;
    const bx = b.x + b.w - sz - 4 / effZ, by = b.y + 4 / effZ;
    c.fillStyle = 'rgba(24,24,27,.88)';
    c.strokeStyle = '#3b82f6';
    c.lineWidth = 1.2 / effZ;
    c.beginPath();
    c.roundRect(bx, by, sz, sz, 4 / effZ);
    c.fill();
    c.stroke();
    c.font = (11 / effZ) + 'px "Segoe UI", sans-serif';
    c.fillStyle = '#60a5fa';
    c.textBaseline = 'middle';
    c.fillText('🔗', bx + 2.5 / effZ, by + sz / 2 + 0.5 / effZ);
  }

  c.restore();
}

// ---------- Mipmaps em Memória (Zoom Longe) & Viewport Culling ----------
const _imgMipCache = new WeakMap();
let _mipBuildsThisFrame = 0;
let _mipRafPending = false;

function _buildMipChain(im) {
  const mips = [];
  let prev = im;
  let w = im.naturalWidth, h = im.naturalHeight;
  while (Math.max(w, h) > 256 && mips.length < 4) {
    w = Math.max(1, Math.round(w * 0.5));
    h = Math.max(1, Math.round(h * 0.5));
    const mc = document.createElement('canvas');
    mc.width = w;
    mc.height = h;
    const mctx = mc.getContext('2d');
    if (mctx) {
      mctx.imageSmoothingEnabled = true;
      mctx.imageSmoothingQuality = 'high';
      mctx.drawImage(prev, 0, 0, w, h);
      mips.push(mc);
      prev = mc;
    } else {
      break;
    }
  }
  _imgMipCache.set(im, mips);
  return mips;
}

function getBestMipSource(im, drawnPxW, drawnPxH) {
  const natW = im.naturalWidth, natH = im.naturalHeight;
  if (!natW || !natH || Math.max(natW, natH) <= 320) return im;
  if (drawnPxW >= natW * 0.56 && drawnPxH >= natH * 0.56) return im;

  let mips = _imgMipCache.get(im);
  if (!mips) {
    if (_mipBuildsThisFrame >= 2) {
      if (!_mipRafPending) {
        _mipRafPending = true;
        requestAnimationFrame(() => { _mipRafPending = false; draw(); });
      }
      return im;
    }
    _mipBuildsThisFrame++;
    mips = _buildMipChain(im);
  }
  let chosen = im;
  for (let i = 0; i < mips.length; i++) {
    const m = mips[i];
    if (m.width >= drawnPxW * 1.12 && m.height >= drawnPxH * 1.12) {
      chosen = m;
    } else {
      break;
    }
  }
  return chosen;
}

function isObjVisibleInView(o, vx0, vy0, vx1, vy1) {
  if (!o) return false;
  if (o === editing) return true;
  if (o.type === 'kanban' || o.type === 'calc') return false;
  if (!o.rot && o.type !== 'arrow' && o.type !== 'pen' && o.type !== 'highlighter' && o.w > 0 && o.h > 0) {
    const topY = o.type === 'frame' ? (o.y - 44) : o.y;
    return o.x <= vx1 && (o.x + o.w) >= vx0 && topY <= vy1 && (o.y + o.h) >= vy0;
  }
  const b = bbox(o);
  return b.x <= vx1 && (b.x + b.w) >= vx0 && b.y <= vy1 && (b.y + b.h) >= vy0;
}

function drawConnectorDots(o, activeSide = null) {
  for (const s of getConnectorSides(o)) {
    const hp = sideHandlePos(o, s);
    const isHov = (hoverHandle && hoverHandle.o.id === o.id && hoverHandle.side === s) || activeSide === s;
    const rad = (isHov ? 7 : 5) / cam.z;
    ctx.beginPath();
    ctx.arc(hp.x, hp.y, rad, 0, Math.PI * 2);
    ctx.fillStyle = isHov ? '#3b82f6' : '#18181b';
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.8 / cam.z;
    ctx.fill();
    ctx.stroke();
  }
}

function drawSelectionHandlesLocal(o) {
  const b = objBox(o);
  ctx.save();
  if (o.rot) {
    const ctr = objCenter(o);
    ctx.translate(ctr.x, ctr.y);
    ctx.rotate(o.rot);
    ctx.translate(-ctr.x, -ctr.y);
  }
  const pad = isResizable(o) ? 0 : 4 / cam.z;
  ctx.strokeStyle = o.locked ? '#f59e0b' : '#3b82f6';
  ctx.lineWidth = 1.5 / cam.z;
  ctx.setLineDash(o.groupId ? [6 / cam.z, 3 / cam.z] : []);
  ctx.strokeRect(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad);
  ctx.setLineDash([]);

  if (o.locked) {
    ctx.font = (13 / cam.z) + 'px sans-serif';
    ctx.fillText('🔒', b.x + 4 / cam.z, b.y - 6 / cam.z);
    ctx.restore();
    return;
  }

  // Highlight de corte na borda da imagem
  const cropSide = (drag && drag.mode === 'crop' && drag.o.id === o.id) ? drag.side : (hoverCrop && hoverCrop.o.id === o.id ? hoverCrop.side : null);
  if (cropSide) {
    const cxGap = Math.min(13 / cam.z, b.w * 0.25);
    const cyGap = Math.min(13 / cam.z, b.h * 0.25);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.6 / cam.z;
    ctx.beginPath();
    if (cropSide === 'top') { ctx.moveTo(b.x + cxGap, b.y); ctx.lineTo(b.x + b.w - cxGap, b.y); }
    else if (cropSide === 'bottom') { ctx.moveTo(b.x + cxGap, b.y + b.h); ctx.lineTo(b.x + b.w - cxGap, b.y + b.h); }
    else if (cropSide === 'left') { ctx.moveTo(b.x, b.y + cyGap); ctx.lineTo(b.x, b.y + b.h - cyGap); }
    else if (cropSide === 'right') { ctx.moveTo(b.x + b.w, b.y + cyGap); ctx.lineTo(b.x + b.w, b.y + b.h - cyGap); }
    ctx.stroke();
  }

  if (!drag && sel.size === 1) {
    // Destaque da célula/linha/coluna ativa na Tabela
    if (o.type === 'table') {
      const rc = getActiveCellForTable(o);
      const { colX, colW, rowY, rowH } = getTableLayout(o);
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 / cam.z;
      ctx.setLineDash([4 / cam.z, 3 / cam.z]);
      if (tableColorScope === 'row') {
        ctx.strokeRect(o.x + 1.5 / cam.z, rowY[rc.r] + 1.5 / cam.z, o.w - 3 / cam.z, rowH[rc.r] - 3 / cam.z);
      } else if (tableColorScope === 'col') {
        ctx.strokeRect(colX[rc.c] + 1.5 / cam.z, o.y + 1.5 / cam.z, colW[rc.c] - 3 / cam.z, o.h - 3 / cam.z);
      } else if (tableColorScope === 'cell') {
        ctx.strokeRect(colX[rc.c] + 1.5 / cam.z, rowY[rc.r] + 1.5 / cam.z, colW[rc.c] - 3 / cam.z, rowH[rc.r] - 3 / cam.z);
      } else {
        ctx.globalAlpha = 0.65;
        ctx.strokeRect(colX[rc.c] + 2 / cam.z, rowY[rc.r] + 2 / cam.z, colW[rc.c] - 4 / cam.z, rowH[rc.r] - 4 / cam.z);
      }
      ctx.restore();
      // Destaque extra das células em seleção para Cálculos da Tabela
      if ($('tableCalcPanel').classList.contains('open') && tcalcState.tableId === o.id && tcalcState.srcType === 'cells' && tcalcState.pickedCells.length) {
        ctx.save();
        ctx.strokeStyle = '#4ade80';
        ctx.fillStyle = 'rgba(74,222,128,.14)';
        ctx.lineWidth = 2 / cam.z;
        tcalcState.pickedCells.forEach((pc, idx) => {
          if (pc.r < o.rows && pc.c < o.cols) {
            ctx.fillRect(colX[pc.c] + 2 / cam.z, rowY[pc.r] + 2 / cam.z, colW[pc.c] - 4 / cam.z, rowH[pc.r] - 4 / cam.z);
            ctx.strokeRect(colX[pc.c] + 2 / cam.z, rowY[pc.r] + 2 / cam.z, colW[pc.c] - 4 / cam.z, rowH[pc.r] - 4 / cam.z);
            ctx.fillStyle = '#4ade80';
            ctx.font = '700 ' + (10 / cam.z) + 'px "Segoe UI", sans-serif';
            ctx.fillText('#' + (idx + 1), colX[pc.c] + 4 / cam.z, rowY[pc.r] + 12 / cam.z);
            ctx.fillStyle = 'rgba(74,222,128,.14)';
          }
        });
        ctx.restore();
      }
    }
    // 4 cantos + 4 lados de resize (ou modo corte na imagem / canto SE no Texto)
    if (isResizable(o)) {
      if (!(o.type === 'image' && cropModeId === o.id)) {
        for (const sh of SIDE_HANDLES) {
          const sp = cornerPosLocal(o, sh);
          const isHovS = hoverCorner && hoverCorner.o.id === o.id && hoverCorner.corner === sh;
          const horizPill = (sh === 'n' || sh === 's');
          const pw = (horizPill ? (isHovS ? 14 : 11) : (isHovS ? 6.5 : 5)) / cam.z;
          const ph = (horizPill ? (isHovS ? 6.5 : 5) : (isHovS ? 14 : 11)) / cam.z;
          ctx.beginPath();
          ctx.roundRect(sp.x - pw / 2, sp.y - ph / 2, pw, ph, 3 / cam.z);
          ctx.fillStyle = isHovS ? '#dbeafe' : '#ffffff';
          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = 1.8 / cam.z;
          ctx.fill();
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4 / cam.z;
        ctx.setLineDash([6 / cam.z, 4 / cam.z]);
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.setLineDash([]);
      }
      for (const c of CORNERS) {
        const cp = cornerPosLocal(o, c);
        const isHov = hoverCorner && hoverCorner.o.id === o.id && hoverCorner.corner === c;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, (isHov ? 6.8 : 5.2) / cam.z, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2 / cam.z;
        ctx.fill();
        ctx.stroke();
      }
    } else if (o.type === 'text') {
      for (const sh of ['w', 'e']) {
        const sp = {
          x: sh === 'w' ? b.x - pad : b.x + b.w + pad,
          y: b.y + b.h / 2
        };
        const isHovS = hoverCorner && hoverCorner.o.id === o.id && hoverCorner.corner === sh;
        const pw = (isHovS ? 6.5 : 5) / cam.z;
        const ph = (isHovS ? 14 : 11) / cam.z;
        ctx.beginPath();
        ctx.roundRect(sp.x - pw / 2, sp.y - ph / 2, pw, ph, 3 / cam.z);
        ctx.fillStyle = isHovS ? '#dbeafe' : '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.8 / cam.z;
        ctx.fill();
        ctx.stroke();
      }
      for (const c of CORNERS) {
        const cp = {
          x: c.includes('w') ? b.x - pad : b.x + b.w + pad,
          y: c.includes('n') ? b.y - pad : b.y + b.h + pad
        };
        const isHov = hoverCorner && hoverCorner.o.id === o.id && hoverCorner.corner === c;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, (isHov ? 6.8 : 5.2) / cam.z, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2 / cam.z;
        ctx.fill();
        ctx.stroke();
      }
    }
    // Alça de rotação ↻ acima do objeto
    if (isRotatable(o)) {
      const rp = rotHandlePosLocal(o);
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 1.4 / cam.z;
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y - pad);
      ctx.lineTo(rp.x, rp.y);
      ctx.stroke();

      const isHovR = hoverRot && hoverRot.id === o.id;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, (isHovR ? 8 : 6.5) / cam.z, 0, Math.PI * 2);
      ctx.fillStyle = isHovR ? '#3b82f6' : '#18181b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6 / cam.z;
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function updateContextBar() {
  const bar = $('ctxBar');
  if (standaloneFontAnchor) {
    bar.style.display = 'none';
    positionActiveCtxPop();
    return;
  }
  if (sel.size === 0 || drag) {
    bar.style.display = 'none';
    closeCtxPops();
    return;
  }
  const items = [...sel].map(get).filter(Boolean);
  if (!items.length) {
    bar.style.display = 'none';
    closeCtxPops();
    return;
  }

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  items.forEach(o => { const b = bbox(o); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });

  const one = items.length === 1 ? items[0] : null;
  const names = { ...SHAPE_NAMES, text: 'Texto', arrow: 'Seta', note: 'Post-it', pen: 'Traço', highlighter: 'Marca-texto', image: 'Imagem', checklist: 'Checklist', frame: 'Frame', table: 'Tabela' };
  $('ctxType').textContent = one ? (one.type === 'arrow' ? (one.fixed ? 'Seta Fixa' : (one.heads === 'none' ? (one.curved ? 'Linha Curva' : 'Linha') : 'Seta')) : (names[one.type] || 'Item')) : items.length + ' itens';

  const hasDualColor = items.some(o => ['note','table','frame','arrow','checklist'].includes(o.type) || isShape(o));
  const onlyChecklist = items.length > 0 && items.every(o => o.type === 'checklist');
  const canQuickThemes = items.length > 0 && items.every(o => o.type === 'table' || o.type === 'checklist');
  const hasTable = items.some(o => o.type === 'table');
  const onlyImages = items.every(o => o.type === 'image');
  const hasStroke = items.some(o => ['arrow','pen','highlighter','frame','note','table','checklist'].includes(o.type) || isShape(o));

  $('styleTargetRow').style.display = (hasDualColor && !onlyChecklist) ? 'block' : 'none';
  if ($('styleChecklistTargetRow')) $('styleChecklistTargetRow').style.display = onlyChecklist ? 'block' : 'none';
  if (!hasDualColor && styleColorTarget === 'border') {
    styleColorTarget = 'fill';
    $('targetFillBtn').classList.add('on');
    $('targetBorderBtn').classList.remove('on');
    $('ctxTargetFillBtn')?.classList.add('on');
    $('ctxTargetBorderBtn')?.classList.remove('on');
  }
  $('styleTableScopeRow').style.display = (hasTable && styleColorTarget === 'fill') ? 'block' : 'none';

  // 1) Botão expansível Amarelo: 🎨 Cores (inclui Temas Rápidos p/ Tabela/Checklist, paleta 5x5+5, escopos e espessura)
  const canColors = !onlyImages || hasStroke;
  $('ctxBtnColors').style.display = canColors ? 'inline-flex' : 'none';

  const ctxQt = $('ctxQuickThemesWrap');
  if (ctxQt) {
    ctxQt.style.display = canQuickThemes ? 'flex' : 'none';
    if (canQuickThemes) {
      renderQuickThemesBar(ctxQt, {
        getCurrentTheme: () => extractQuickThemeFromCanvasObj(items[0]),
        onApply: th => {
          let changed = false;
          items.forEach(o => { if (applyQuickThemeToCanvasObj(o, th)) changed = true; });
          if (changed) { commit(); updateContextBar(); renderColorButtons(); draw(); }
        },
        onRefresh: () => { updateContextBar(); renderColorButtons(); }
      });
    }
  }

  if ($('ctxChecklistTargetWrap')) {
    $('ctxChecklistTargetWrap').style.display = onlyChecklist ? 'inline-flex' : 'none';
    document.querySelectorAll('[data-cltarget]').forEach(b => b.classList.toggle('on', b.dataset.cltarget === checklistColorTarget));
  }
  if ($('ctxDualTargetWrap')) {
    $('ctxDualTargetWrap').style.display = (hasDualColor && !onlyChecklist) ? 'inline-flex' : 'none';
    $('ctxTargetFillBtn')?.classList.toggle('on', styleColorTarget === 'fill');
    $('ctxTargetBorderBtn')?.classList.toggle('on', styleColorTarget === 'border');
  }

  if ($('ctxChecklistTaskBox')) {
    const showTaskBox = onlyChecklist && checklistColorTarget === 'task';
    $('ctxChecklistTaskBox').style.display = showTaskBox ? 'flex' : 'none';
    if (showTaskBox && one) {
      const tSel = $('ctxChecklistTaskSel');
      const arr = Array.isArray(one.items) ? one.items : [];
      if (activeChecklistItem.id === one.id && checklistTaskSelection !== 'all') {
        const clamped = Math.max(0, Math.min(Math.max(0, arr.length - 1), activeChecklistItem.idx));
        checklistTaskSelection = String(clamped);
      } else if (checklistTaskSelection !== 'all') {
        const curIdx = parseInt(checklistTaskSelection, 10);
        if (isNaN(curIdx) || curIdx < 0 || curIdx >= arr.length) checklistTaskSelection = '0';
      }
      if (tSel) {
        let optHtml = `<option value="all">Todas as tarefas (${arr.length})</option>`;
        arr.forEach((it, idx) => {
          const preview = (it.t || 'Tarefa').replace(/</g, '&lt;').slice(0, 22);
          optHtml += `<option value="${idx}">${idx + 1}. ${preview}</option>`;
        });
        tSel.innerHTML = optHtml;
        tSel.value = arr.length ? checklistTaskSelection : 'all';
      }
      document.querySelectorAll('[data-cltasksub]').forEach(x => x.classList.toggle('on', x.dataset.cltasksub === checklistTaskSubTarget));
      let hasCustomTaskCol = false;
      if (checklistTaskSelection === 'all') hasCustomTaskCol = arr.some(it => it && (it.bg || it.tc));
      else {
        const it = arr[parseInt(checklistTaskSelection, 10) || 0];
        hasCustomTaskCol = !!(it && (it.bg || it.tc));
      }
      if ($('ctxClearChecklistTaskCol')) $('ctxClearChecklistTaskCol').style.display = hasCustomTaskCol ? 'inline-flex' : 'none';
    }
  }

  if ($('ctxChecklistAddBtnRow')) {
    $('ctxChecklistAddBtnRow').style.display = onlyChecklist ? 'flex' : 'none';
    if (onlyChecklist) {
      const isWhite = one ? (one.addBtnMode === 'white') : false;
      $('clAddBlackBtn')?.classList.toggle('on', !isWhite);
      $('clAddWhiteBtn')?.classList.toggle('on', isWhite);
    }
  }

  $('ctxTableScopeWrap').style.display = (hasTable && (!hasDualColor || styleColorTarget === 'fill')) ? 'inline-flex' : 'none';
  document.querySelectorAll('[data-tscope]').forEach(b => b.classList.toggle('on', b.dataset.tscope === tableColorScope));

  $('ctxColorGroup').style.display = onlyImages ? 'none' : 'inline-flex';
  const lblMap = { bg: 'Cor do Fundo', header: 'Cor do Cabeçalho', task: (checklistTaskSubTarget === 'tc' ? 'Texto da Tarefa' : 'Fundo da Tarefa'), border: 'Cor da Borda' };
  $('ctxColorLbl').textContent = onlyChecklist ? (lblMap[checklistColorTarget] || 'Cor') : (hasDualColor ? (styleColorTarget === 'border' ? 'Cor da Borda' : 'Cor do Fundo') : 'Personalizada');
  $('ctxBorderColorGroup').style.display = 'none';

  let showClearCellCol = false;
  if (one && !onlyImages) {
    const activeHex = getActiveStyleHex();
    if (one.type === 'table' && styleColorTarget === 'fill') {
      const rc = getActiveCellForTable(one);
      if (tableColorScope === 'cell') showClearCellCol = !!(one.cellColors && one.cellColors[rc.r + ',' + rc.c]);
      else if (tableColorScope === 'row') showClearCellCol = !!(one.rowColors && one.rowColors[rc.r]);
      else if (tableColorScope === 'col') showClearCellCol = !!(one.colColors && one.colColors[rc.c]);
      else showClearCellCol = !!((one.cellColors && Object.keys(one.cellColors).length) || (one.rowColors && Object.keys(one.rowColors).length) || (one.colColors && Object.keys(one.colColors).length));
    }
    if (activeHex && activeHex.length === 7) {
      $('ctxColor').value = activeHex;
      $('ctxColorDot').style.background = activeHex;
    }
  }
  $('ctxClearCellColor').style.display = showClearCellCol ? 'inline-flex' : 'none';

  if ($('ctxPaletteMount')) {
    $('ctxPaletteMount').style.display = onlyImages ? 'none' : 'flex';
    if (!onlyImages) {
      renderWbPaletteGrid($('ctxPaletteMount'), {
        getCurrent: () => getActiveStyleHex(),
        onPick: (c, isFinal) => applyColor(c, isFinal, 'auto')
      });
    }
  }

  const hasShape = items.some(o => o.type === 'frame' || isShape(o) || (o.type === 'arrow' && !o.fixed));
  $('ctxFillWrap').style.display = hasShape ? 'inline-flex' : 'none';
  if (hasShape && one) {
    const fm = one.fillMode || (one.type === 'arrow' ? 'solid' : 'soft');
    document.querySelectorAll('[data-fill]').forEach(b => b.classList.toggle('on', b.dataset.fill === fm));
  }

  $('ctxStrokeWrap').style.display = hasStroke ? 'inline-flex' : 'none';
  if (one && hasStroke) {
    const sw = one.s !== undefined ? one.s : (one.type === 'checklist' ? 1.8 : (one.type === 'table' || one.type === 'frame' ? 2 : 3));
    $('ctxStroke').min = ((['note','table','checklist'].includes(one.type) || isShape(one)) && one.fillMode !== 'none') ? '0' : '1';
    $('ctxStroke').value = sw;
    $('ctxStrokeVal').textContent = sw + 'px';
  }

  // 2) Cálculos da Tabela (mantido direto na barra) + Botão expansível Verde: ⊞ Expandir
  $('ctxTableCalc').style.display = hasTable ? 'inline-flex' : 'none';
  $('ctxTableCalc').classList.toggle('on', !!(one && one.type === 'table' && $('tableCalcPanel').classList.contains('open') && tcalcState.tableId === one.id));
  $('ctxBtnExpand').style.display = hasTable ? 'inline-flex' : 'none';

  // 3) Botão expansível Azul: ⇅ Ordenação
  const canSort = items.some(o => !o.locked && (['note','checklist','table','text'].includes(o.type) || (isShape(o) && (o.t || '').includes('\n'))));
  $('ctxBtnSort').style.display = canSort ? 'inline-flex' : 'none';

  // 4) Botão expansível Laranja: 🔤 Fonte (escopo tabela, estilo, tamanho, cor da escrita, B, I, U, alinhamento)
  const hasText = items.some(o => ['text','note','checklist','frame','table'].includes(o.type) || isShape(o));
  const hasAlign = items.some(o => ['text','note','table'].includes(o.type) || isShape(o));
  $('ctxBtnFont').style.display = hasText ? 'inline-flex' : 'none';
  $('ctxFontTableScopeWrap').style.display = hasTable ? 'inline-flex' : 'none';
  $('ctxAlignRow').style.display = hasAlign ? 'flex' : 'none';
  if (hasText && one) {
    const fs = one.type === 'table' ? Math.max(1, Number(one.fs) || 15) : getFS(one);
    $('ctxFont').value = Math.min(200, fs);
    if ($('ctxFontInput') && document.activeElement !== $('ctxFontInput')) $('ctxFontInput').value = fs;
    if ($('ctxFontVal')) $('ctxFontVal').textContent = fs + 'px';
    $('ctxFontFamily').value = one.ff || 'sans';
    $('ctxBold').classList.toggle('on', !!one.bold);
    $('ctxItalic').classList.toggle('on', !!one.italic);
    $('ctxUnderline').classList.toggle('on', !!one.underline);
    $('ctxTextBg').style.display = one.type === 'text' ? 'inline-flex' : 'none';
    $('ctxTextBg').classList.toggle('on', !!one.textBg);

    if (hasAlign) {
      const rc = one.type === 'table' ? getActiveCellForTable(one) : null;
      const al = one.type === 'table' ? getEffectiveCellAlign(one, rc.r, rc.c) : (one.align || 'left');
      $('ctxAlignL').classList.toggle('on', al === 'left');
      $('ctxAlignC').classList.toggle('on', al === 'center');
      $('ctxAlignR').classList.toggle('on', al === 'right');
    }

    let txtHex = '#ffffff';
    let hasCustomTc = false;
    if (one.type === 'table') {
      const rc = getActiveCellForTable(one);
      txtHex = getEffectiveCellTextColor(one, rc.r, rc.c);
      if (tableColorScope === 'cell') hasCustomTc = !!(one.cellTextColors && one.cellTextColors[rc.r + ',' + rc.c]);
      else if (tableColorScope === 'row') hasCustomTc = !!(one.rowTextColors && one.rowTextColors[rc.r]);
      else if (tableColorScope === 'col') hasCustomTc = !!(one.colTextColors && one.colTextColors[rc.c]);
      else hasCustomTc = !!(one.tc || (one.cellTextColors && Object.keys(one.cellTextColors).length) || (one.rowTextColors && Object.keys(one.rowTextColors).length) || (one.colTextColors && Object.keys(one.colTextColors).length));
    } else if (one.type === 'text') {
      txtHex = one.tc || one.c || '#ffffff';
      hasCustomTc = false;
    } else if (one.type === 'note') {
      txtHex = one.tc || (isColorVeryLight(one.c || '#fef08a') ? '#111111' : '#ffffff');
      hasCustomTc = !!one.tc;
    } else if (one.type === 'checklist') {
      txtHex = one.tc || (isColorVeryLight(one.bg || '#181820') ? '#111827' : '#f4f4f5');
      hasCustomTc = !!one.tc;
    } else {
      txtHex = one.tc || '#f4f4f5';
      hasCustomTc = !!one.tc;
    }
    if (txtHex && txtHex.length === 7) {
      $('ctxTextColor').value = txtHex;
      $('ctxTextColorDot').style.background = txtHex;
      $('ctxTextColorDot').style.color = isColorVeryLight(txtHex) ? '#111111' : '#ffffff';
    }
    $('ctxClearTextColor').style.display = hasCustomTc ? 'inline-flex' : 'none';
    if (editing === one && activeRichTarget && activeRichTarget.savedSel && activeRichTarget.savedSel.end > activeRichTarget.savedSel.start) {
      syncFontPopControlsFromRichTarget();
    }
  }

  // 5) Botão expansível Rosa: ↔ Seta / Linha
  const hasArrow = items.some(o => o.type === 'arrow');
  $('ctxBtnArrow').style.display = hasArrow ? 'inline-flex' : 'none';
  if (!hasArrow && activeCtxPop === 'arrow') closeCtxPops();

  $('ctxCurveRow').style.display = hasArrow ? 'flex' : 'none';
  $('ctxCurveWrap').style.display = hasArrow ? 'inline-flex' : 'none';
  $('ctxLineStyleWrap').style.display = hasArrow ? 'inline-flex' : 'none';
  $('ctxHeadsWrap').style.display = hasArrow ? 'inline-flex' : 'none';
  if (hasArrow) {
    const isPureLine = one && one.type === 'arrow' && one.heads === 'none' && !one.fixed;
    const isFixed = !!(one && one.type === 'arrow' && one.fixed);
    $('ctxBtnArrow').innerHTML = (isFixed ? 'Seta Fixa' : (isPureLine ? 'Linha' : 'Seta')) + ' <span class="exp-caret">▴</span>';
    $('ctxArrowPopTitle').textContent = isFixed ? '🧲 Opções da Seta Fixa' : (isPureLine ? '∿ Opções de Linha' : '↔ Opções de Seta');
    const isCurv = one ? !!one.curved : defaultCurved;
    $('ctxStraight').classList.toggle('on', !isCurv);
    $('ctxCurved').classList.toggle('on', isCurv);
    $('ctxResetBend').style.display = (one && one.cOff) ? 'inline-flex' : 'none';
    const curLStyle = (one && one.lineStyle) || 'solid';
    document.querySelectorAll('[data-lstyle]').forEach(b => b.classList.toggle('on', b.dataset.lstyle === curLStyle));
    const curHeads = (one && one.heads) || 'end';
    document.querySelectorAll('[data-heads]').forEach(b => b.classList.toggle('on', b.dataset.heads === curHeads));
    $('ctxHeadSizeWrap').style.display = curHeads === 'none' ? 'none' : 'inline-flex';
    const hsVal = one ? getArrowHeadSize(one) : defaultHeadSize;
    $('ctxHeadSize').value = hsVal;
    $('ctxHeadSizeVal').textContent = hsVal + 'px';

    const abCol = (one && one.bc) || '#000000';
    const abW = one && one.bw !== undefined ? Math.max(0, Math.min(10, Number(one.bw) || 0)) : 0;
    if (abCol.length === 7) {
      $('ctxArrowBorderCol').value = abCol;
      $('ctxArrowBorderDot').style.background = abCol;
      $('ctxArrowBorderDot').style.color = isColorVeryLight(abCol) ? '#111111' : '#ffffff';
    }
    $('ctxArrowBorderW').value = abW;
    $('ctxArrowBorderWVal').textContent = abW + 'px';

    const canFix = !!(one && one.type === 'arrow' && (
      one.fixed || (one.a.id && one.b.id && one.a.id !== one.b.id && get(one.a.id)?.type !== 'arrow' && get(one.b.id)?.type !== 'arrow')
    ));
    $('ctxFixedRow').style.display = canFix ? 'flex' : 'none';
    if (canFix) {
      $('ctxFixedToggle').classList.toggle('on', !!one.fixed);
      $('ctxFixedToggle').textContent = one.fixed ? '🧲 Grudado (Seta Fixa)' : '🧲 Grudar itens (Seta Fixa)';
      $('ctxFixedGapWrap').style.display = one.fixed ? 'inline-flex' : 'none';
      const fg = Math.max(6, Math.min(40, Number(one.fixedGap ?? 14)));
      $('ctxFixedGap').value = fg;
      $('ctxFixedGapVal').textContent = fg + 'px';
    }
  } else {
    $('ctxResetBend').style.display = 'none';
    $('ctxHeadSizeWrap').style.display = 'none';
    $('ctxFixedRow').style.display = 'none';
  }

  if (cropModeId && (!sel.has(cropModeId) || sel.size !== 1)) cropModeId = 0;

  $('ctxEdit').style.display = (one && !one.locked && (['text','note','checklist','frame','table'].includes(one.type) || isShape(one))) ? 'inline-flex' : 'none';
  $('ctxEdit').classList.toggle('on', !!(one && editing === one));
  $('ctxCropMode').style.display = (one && !one.locked && one.type === 'image') ? 'inline-flex' : 'none';
  $('ctxCropMode').classList.toggle('on', !!(one && cropModeId === one.id));
  $('ctxResetCrop').style.display = items.some(o => o.type === 'image' && hasCrop(o) && !o.locked) ? 'inline-flex' : 'none';
  $('ctxResetRot').style.display = items.some(o => o.rot && Math.abs(o.rot) > 0.01 && !o.locked) ? 'inline-flex' : 'none';

  const firstG = items[0].groupId;
  const allGrouped = firstG && items.every(o => o.groupId === firstG);
  $('ctxGroup').style.display = (items.length >= 2 || allGrouped) ? 'inline-flex' : 'none';
  $('ctxGroup').textContent = allGrouped ? '🔓 Desagrupar' : '🔗 Agrupar';

  const allLocked = items.every(o => o.locked);
  $('ctxLock').textContent = allLocked ? '🔒' : '🔓';
  $('ctxLock').classList.toggle('on', allLocked);
  $('ctxLink').classList.toggle('on', items.some(o => !!o.link));
  if ($('ctxExport')) {
    $('ctxExport').textContent = (one && one.type === 'frame') ? t('ctx.export_frame') : '📤';
    $('ctxExport').title = t('ctx.export_tip');
  }

  bar.style.display = 'flex';
  bar.style.left = '0px';
  bar.style.top = '0px';
  const sp = w2s((x0 + x1) / 2, y0);
  let topClearY = sp.y;
  let bottomClearY = w2s((x0 + x1) / 2, y1).y;
  items.forEach(o => {
    if (o.type === 'frame') {
      const titleTop = w2s(o.x, o.y - (o.fs || 15) - 8).y;
      topClearY = Math.min(topClearY, titleTop);
    }
    if (!o.locked) {
      if (isConnectable(o)) {
        for (const s of getConnectorSides(o)) {
          const hp = sideHandlePos(o, s);
          const hsy = w2s(hp.x, hp.y).y;
          topClearY = Math.min(topClearY, hsy - 8);
          bottomClearY = Math.max(bottomClearY, hsy + 8);
        }
      }
      if (sel.size === 1 && isRotatable(o)) {
        const rp = toWorld(o, rotHandlePosLocal(o));
        const rsy = w2s(rp.x, rp.y).y;
        topClearY = Math.min(topClearY, rsy - 9);
        bottomClearY = Math.max(bottomClearY, rsy + 9);
      }
    }
  });
  const bw = bar.offsetWidth || 320;
  const bh = bar.offsetHeight || 38;
  const left = Math.max(10, Math.min(innerWidth - bw - 72, sp.x - bw / 2));
  let minTop = 10;
  const topRightEl = $('topRight');
  if (topRightEl && topRightEl.offsetParent !== null) {
    const tr = topRightEl.getBoundingClientRect();
    if (tr.top < 80 && left < tr.right + 8 && left + bw > tr.left - 8) {
      minTop = Math.max(minTop, Math.ceil(tr.bottom) + 8);
    }
  }
  const gap = 14;
  const desiredTop = topClearY - bh - gap;
  let top;
  if (desiredTop >= minTop) {
    top = desiredTop;
  } else if (bottomClearY + gap + bh <= innerHeight - 10) {
    top = bottomClearY + gap;
  } else {
    top = Math.max(minTop, Math.min(innerHeight - bh - 10, desiredTop));
  }
  bar.style.left = Math.round(left) + 'px';
  bar.style.top = Math.round(top) + 'px';
  positionActiveCtxPop();
}

function draw() {
  _mipBuildsThisFrame = 0;
  const d = devicePixelRatio || 1;
  const curBg = bgColor || '#000000';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = curBg;
  ctx.fillRect(0, 0, cv.width, cv.height);

  ctx.setTransform(d * cam.z, 0, 0, d * cam.z, d * cam.x, d * cam.y);

  // Fundo do quadro atual: Liso, Pontilhado ou Quadriculado com contraste automático
  if (bgMode !== 'none' && cam.z > 0.25) {
    const gs = 40;
    const x0 = Math.floor(-cam.x / cam.z / gs) * gs, x1 = (innerWidth - cam.x) / cam.z;
    const y0 = Math.floor(-cam.y / cam.z / gs) * gs, y1 = (innerHeight - cam.y) / cam.z;
    const lightBoard = isColorVeryLight(curBg);
    if (bgMode === 'dots') {
      ctx.fillStyle = lightBoard ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.12)';
      const sz = Math.max(1.3 / cam.z, 1.3);
      for (let x = x0; x < x1; x += gs)
        for (let y = y0; y < y1; y += gs)
          ctx.fillRect(x, y, sz, sz);
    } else if (bgMode === 'grid') {
      ctx.strokeStyle = lightBoard ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.065)';
      ctx.lineWidth = 1 / cam.z;
      ctx.beginPath();
      for (let x = x0; x < x1; x += gs) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
      for (let y = y0; y < y1; y += gs) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
      ctx.stroke();
    }
  }

  // Prévia fantasma da imagem inteira durante o corte (Crop)
  if (drag && drag.mode === 'crop') {
    const im = imgCache[drag.o.id];
    if (im && im.complete && im.naturalWidth) {
      ctx.save();
      if (drag.rot) {
        ctx.translate(drag.cx0, drag.cy0);
        ctx.rotate(drag.rot);
        ctx.translate(-drag.cx0, -drag.cy0);
      }
      ctx.globalAlpha = 0.22;
      ctx.drawImage(im, drag.fullX, drag.fullY, drag.fullW, drag.fullH);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(161,161,170,.55)';
      ctx.lineWidth = 1.2 / cam.z;
      ctx.setLineDash([5 / cam.z, 4 / cam.z]);
      ctx.strokeRect(drag.fullX, drag.fullY, drag.fullW, drag.fullH);
      ctx.restore();
    }
  }

  // Viewport Culling total: desenha apenas objetos visíveis na tela (+ margem de sombra/alças)
  const cullMargin = 140 / cam.z;
  const vx0 = -cam.x / cam.z - cullMargin;
  const vy0 = -cam.y / cam.z - cullMargin;
  const vx1 = (innerWidth - cam.x) / cam.z + cullMargin;
  const vy1 = (innerHeight - cam.y) / cam.z + cullMargin;

  // Desenha Frames primeiro ao fundo, depois o restante na ordem
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (o.type === 'frame' && isObjVisibleInView(o, vx0, vy0, vx1, vy1)) drawObj(ctx, o);
  }
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (o.type !== 'frame' && isObjVisibleInView(o, vx0, vy0, vx1, vy1)) drawObj(ctx, o);
  }

  // Guias magnéticas de alinhamento (Smart Guides)
  if (smartGuides.length) {
    ctx.save();
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 1.2 / cam.z;
    ctx.setLineDash([4 / cam.z, 4 / cam.z]);
    smartGuides.forEach(g => {
      ctx.beginPath();
      ctx.moveTo(g.x1, g.y1);
      ctx.lineTo(g.x2, g.y2);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Seleção + Conectores + Vértices + Alça de Rotação
  sel.forEach(i => {
    const o = get(i);
    if (!o || o === editing) return;
    if (o.type === 'arrow') {
      const g = arrowGeom(o);
      [g.a, g.b].forEach(q => {
        ctx.beginPath();
        ctx.arc(q.x, q.y, 5.5 / cam.z, 0, Math.PI * 2);
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8 / cam.z;
        ctx.fill(); ctx.stroke();
      });
      if (sel.size === 1 && !o.locked) {
        ctx.beginPath();
        ctx.arc(g.mid.x, g.mid.y, 5 / cam.z, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2 / cam.z;
        ctx.fill(); ctx.stroke();
      }
      if (!drag && !o.locked && isConnectable(o)) drawConnectorDots(o);
    } else {
      drawSelectionHandlesLocal(o);
      if (!drag && !o.locked && isConnectable(o)) drawConnectorDots(o);
    }
  });

  if (!drag) {
    if (typeof kbSelectedId !== 'undefined' && kbSelectedId) {
      const kb = get(kbSelectedId);
      if (kb && !kb.locked && isConnectable(kb)) drawConnectorDots(kb);
    }
    if (calcState && calcState.focused && typeof getCalcObj === 'function') {
      const co = getCalcObj();
      if (co && !co.locked && isConnectable(co)) drawConnectorDots(co);
    }
  }

  // Indicador de graus ao girar
  if (drag && drag.mode === 'rotate') {
    const c = objCenter(drag.o);
    const deg = Math.round(((drag.o.rot || 0) * 180 / Math.PI) % 360);
    ctx.save();
    ctx.font = '600 ' + (12 / cam.z) + 'px "Segoe UI", sans-serif';
    ctx.fillStyle = '#3b82f6';
    ctx.fillText(deg + '°', c.x + 12 / cam.z, c.y - drag.o.h / 2 - 36 / cam.z);
    ctx.restore();
  }

  // Hover de conector em objetos não selecionados
  if (hoverObj && isConnectable(hoverObj) && !sel.has(hoverObj.id) && hoverObj !== editing) {
    if (hoverObj.type === 'arrow') {
      const g = arrowGeom(hoverObj);
      ctx.save();
      ctx.strokeStyle = 'rgba(59,130,246,.52)';
      ctx.lineWidth = Math.max((hoverObj.s || 3) + 6 / cam.z, 8 / cam.z);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(g.a.x, g.a.y);
      if (g.curved) ctx.bezierCurveTo(g.cp1.x, g.cp1.y, g.cp2.x, g.cp2.y, g.b.x, g.b.y);
      else ctx.lineTo(g.b.x, g.b.y);
      ctx.stroke();
      ctx.restore();
      drawConnectorDots(hoverObj, drag && drag.snapSide ? drag.snapSide : null);
    } else {
      const b = objBox(hoverObj);
      ctx.save();
      if (hoverObj.rot) {
        const ctr = objCenter(hoverObj);
        ctx.translate(ctr.x, ctr.y); ctx.rotate(hoverObj.rot); ctx.translate(-ctr.x, -ctr.y);
      }
      ctx.strokeStyle = 'rgba(59,130,246,.45)';
      ctx.lineWidth = 1.2 / cam.z;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
      drawConnectorDots(hoverObj, drag && drag.snapSide ? drag.snapSide : null);
    }
  }

  if (drag && (drag.mode === 'marquee' || drag.mode === 'newshape')) {
    const m = drag.m;
    ctx.strokeStyle = drag.mode === 'marquee' ? '#3b82f6' : color;
    ctx.lineWidth = 1.4 / cam.z;
    ctx.setLineDash([5 / cam.z, 4 / cam.z]);
    if (drag.mode === 'newshape' && SHAPE_TOOLS.includes(tool) && m.w > 2 && m.h > 2) {
      traceShapePath(ctx, tool, m.x, m.y, m.w, m.h);
      if (defaultShapeFill === 'solid') {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.stroke();
    } else {
      ctx.strokeRect(m.x, m.y, m.w, m.h);
      if (drag.mode === 'marquee') {
        ctx.fillStyle = 'rgba(59,130,246,.14)';
        ctx.fillRect(m.x, m.y, m.w, m.h);
      }
    }
    ctx.setLineDash([]);
  }

  // Círculo visual da borracha
  if (tool === 'eraser') {
    ctx.save();
    ctx.strokeStyle = 'rgba(248,113,113,.8)';
    ctx.lineWidth = 1.4 / cam.z;
    ctx.beginPath();
    ctx.arc(lastMouseWorld.x, lastMouseWorld.y, 12 / cam.z, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  $('zoomVal').textContent = Math.round(cam.z * 100) + '%';
  if (typeof syncKanbanTransforms === 'function') syncKanbanTransforms();
  if (typeof syncCalcTransform === 'function') syncCalcTransform();
  updateContextBar();
}

function resize() {
  const d = devicePixelRatio || 1;
  cv.width = innerWidth * d;
  cv.height = innerHeight * d;
  cv.style.width = innerWidth + 'px';
  cv.style.height = innerHeight + 'px';
  draw();
}
addEventListener('resize', resize);

