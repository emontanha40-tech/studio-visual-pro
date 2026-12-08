// Animações nativas do PowerPoint (OOXML <p:timing>), Morph, auto-play de vídeo e acabamentos que o pptxgenjs não escreve.
// Equivalências web → PPTX em docs/REGRAS-SLIDES-PRO.md §8.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const JSZip = require('jszip');

const tgt = (spid) => `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`;

const MC = 'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';
const P14 = 'xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"';
// Transições: equivalentes nativos das transições da web animada (docs/REGRAS-SLIDES-PRO.md §8).
const EFEITO = {
  fade: ['<p:fade/>', 1600], zoom: ['<p:zoom/>', 1400], empurrar: ['<p:push dir="u"/>', 1200],
  cortina: ['<p:wipe dir="r"/>', 1400], dissolver: ['<p:fade thruBlk="1"/>', 1800],
};
export function transicao(nome) {
  if (nome === 'morph') {
    return `<mc:AlternateContent ${MC}><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">` +
      `<p:transition spd="slow" p14:dur="2000" ${P14}><p159:morph option="byObject"/></p:transition>` +
      '</mc:Choice><mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>';
  }
  const [ef, dur] = EFEITO[nome] || EFEITO.fade;
  return `<mc:AlternateContent ${MC}><mc:Choice ${P14} Requires="p14"><p:transition spd="slow" p14:dur="${dur}">${ef}</p:transition></mc:Choice>` +
    `<mc:Fallback><p:transition spd="slow">${ef}</p:transition></mc:Fallback></mc:AlternateContent>`;
}

function construir(slideXml, spec) {
  const ids = new Map([...slideXml.matchAll(/<p:cNvPr id="(\d+)" name="([^"]+)"/g)].map((m) => [m[2], Number(m[1])]));
  const spIds = new Set([...slideXml.matchAll(/<p:sp>\s*<p:nvSpPr>\s*<p:cNvPr id="(\d+)"/g)].map((m) => Number(m[1])));
  let id = 2;
  const c = () => ++id;
  const bhvr = (spid, dur, attr, extra = '') =>
    `<p:cBhvr><p:cTn id="${c()}" dur="${dur}" ${extra}/>${tgt(spid)}${attr ? `<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst>` : ''}</p:cBhvr>`;
  const anim = (spid, dur, attr, de, para) =>
    `<p:anim calcmode="lin" valueType="num">${bhvr(spid, dur, attr, 'decel="100000" fill="hold"')}<p:tavLst>` +
    `<p:tav tm="0"><p:val><p:strVal val="${de}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${para}"/></p:val></p:tav></p:tavLst></p:anim>`;

  function entrada(spid, kind, dur) {
    const setv = `<p:set><p:cBhvr><p:cTn id="${c()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${tgt(spid)}` +
      `<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;
    if (kind === 'wheel') return [21, 1, setv + `<p:animEffect transition="in" filter="wheel(1)">${bhvr(spid, dur)}</p:animEffect>`];
    const fade = `<p:animEffect transition="in" filter="fade">${bhvr(spid, dur)}</p:animEffect>`;
    if (kind === 'fade') return [10, 0, setv + fade];
    if (kind === 'rise') return [42, 0, setv + fade + anim(spid, dur, 'ppt_x', '#ppt_x', '#ppt_x') + anim(spid, dur, 'ppt_y', '#ppt_y+0.05', '#ppt_y')];
    if (kind === 'left' || kind === 'right') {
      const d = kind === 'left' ? '-' : '+';
      return [10, 0, setv + fade + anim(spid, dur, 'ppt_x', `#ppt_x${d}0.06`, '#ppt_x') + anim(spid, dur, 'ppt_y', '#ppt_y', '#ppt_y')];
    }
    const sc = kind === 'pop' ? '0.6' : '1.14';
    return [53, 16, setv + fade + anim(spid, dur, 'ppt_w', `#ppt_w*${sc}`, '#ppt_w') + anim(spid, dur, 'ppt_h', `#ppt_h*${sc}`, '#ppt_h')];
  }

  function continuo(spid, e) {
    const { kind, dur } = e;
    if (kind === 'float' || kind === 'drift' || kind === 'run') {
      const p = { float: 'M 0 0 L 0 -0.012 E', drift: 'M 0 0 L 0.04 0.03 E', run: `M 0 0 L ${(e.dist ?? 0.1).toFixed(4)} 0 E` }[kind];
      const rev = kind === 'run' ? '' : 'autoRev="1" accel="50000" decel="50000"';
      return ['path', 0, `<p:animMotion origin="layout" path="${p}" pathEditMode="relative" ptsTypes="AA">${bhvr(spid, dur, null, `${rev} repeatCount="indefinite" fill="hold"`)}</p:animMotion>`];
    }
    if (kind === 'sway') { // feixe de luz balançando (refletor)
      return ['emph', 8, `<p:animRot by="${e.graus ? Math.round(e.graus * 60000) : 360000}">${bhvr(spid, dur, 'r', 'autoRev="1" repeatCount="indefinite" fill="hold" accel="50000" decel="50000"')}</p:animRot>`];
    }
    const by = { kb: 110000, pulse: 150000, breathe: 112000 }[kind];
    const extra = kind === 'kb' ? 'fill="hold"' : 'autoRev="1" repeatCount="indefinite" fill="hold" accel="50000" decel="50000"';
    return ['emph', 6, `<p:animScale>${bhvr(spid, dur, null, extra)}<p:by x="${by}" y="${by}"/></p:animScale>`];
  }

  const grupos = new Map();
  const xmlGrupos = [];
  spec.groups.forEach((g, gi) => {
    const itens = [];
    if (gi === 0) spec.videos.forEach((v) => ids.has(v.name) && itens.push(['video', v]));
    for (const e of g.fx) for (const n of e.names) if (ids.has(n)) itens.push(['fx', { ...e, spid: ids.get(n) }]);
    if (!itens.length) return;
    let primeiro = true;
    const inner = itens.map(([tipo, e]) => {
      const node = g.click && primeiro ? 'clickEffect' : 'withEffect';
      primeiro = false;
      if (tipo === 'video') {
        const spid = ids.get(e.name);
        return `<p:par><p:cTn id="${c()}" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="${node}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>` +
          `<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="${c()}" dur="${e.dur}" fill="hold"/>${tgt(spid)}</p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par>`;
      }
      let cls, pid, sub, corpo;
      if (e.loop) { [cls, pid, corpo] = continuo(e.spid, e); sub = 0; } else { cls = 'entr'; [pid, sub, corpo] = entrada(e.spid, e.kind, e.dur); }
      const gid = cls === 'entr' ? 0 : cls === 'emph' ? 1 : 2;
      if (!grupos.has(e.spid)) grupos.set(e.spid, new Set());
      grupos.get(e.spid).add(gid);
      return `<p:par><p:cTn id="${c()}" presetID="${pid}" presetClass="${cls}" presetSubtype="${sub}" fill="hold" grpId="${gid}" nodeType="${node}">` +
        `<p:stCondLst><p:cond delay="${Math.round(e.delay)}"/></p:stCondLst><p:childTnLst>${corpo}</p:childTnLst></p:cTn></p:par>`;
    }).join('');
    const cond = g.click ? '<p:cond delay="indefinite"/>' : '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>';
    xmlGrupos.push(`<p:par><p:cTn id="${c()}" fill="hold"><p:stCondLst>${cond}</p:stCondLst><p:childTnLst>` +
      `<p:par><p:cTn id="${c()}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`);
  });
  const videos = spec.videos.filter((v) => ids.has(v.name)).map((v) =>
    `<p:video><p:cMediaNode vol="80000" mute="1"><p:cTn id="${c()}" repeatCount="indefinite" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn>${tgt(ids.get(v.name))}</p:cMediaNode></p:video>`).join('');
  const bld = [...grupos].sort((a, b) => a[0] - b[0]).filter(([s]) => spIds.has(s))
    .flatMap(([s, gs]) => [...gs].sort().map((g) => `<p:bldP spid="${s}" grpId="${g}" animBg="1"/>`)).join('');
  const timing = xmlGrupos.length || videos
    ? '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>' +
      '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' + xmlGrupos.join('') +
      '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>' +
      '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>' +
      videos + '</p:childTnLst></p:cTn></p:par></p:tnLst>' + (bld ? `<p:bldLst>${bld}</p:bldLst>` : '') + '</p:timing>'
    : '';
  const trans = transicao(spec.transition);

  let x = slideXml.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + trans + timing);
  // Tela do iPhone e painéis de mídia com cantos arredondados (vídeo ou imagem).
  x = x.split('<p:pic>').map((parte, k) => {
    if (!k) return parte;
    const m = parte.match(/name="(!!screen|rr_\d+)"/);
    if (!m) return parte;
    const adj = m[1] === '!!screen' ? 15116 : 6000;
    return parte.replace(/<a:prstGeom prst="rect"><a:avLst\/>/, `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${adj}"/></a:avLst>`);
  }).join('<p:pic>');
  // Luzes difusas: borda suavizada (brilho grande, desfoque médio, bokeh pequeno).
  for (const [pref, rad] of [['glow', 1270000], ['blur', 500000], ['bk', 120000]]) {
    x = x.replace(new RegExp(`(name="${pref}_\\d+"[\\s\\S]*?)<\\/p:spPr>`, 'g'), `$1<a:effectLst><a:softEdge rad="${rad}"/></a:effectLst></p:spPr>`);
  }
  // pptxgenjs escreve um <a:pPr> perdido entre runs do mesmo parágrafo.
  x = x.replace(/(<\/a:r>)<a:pPr indent="0" marL="0"><a:buNone\/><\/a:pPr>/g, '$1');
  return x;
}

export async function injetarAnimacoes(buffer, specs) {
  const zip = await JSZip.loadAsync(buffer);
  for (const nome of Object.keys(zip.files)) {
    const m = nome.match(/^ppt\/slides\/slide(\d+)\.xml$/);
    if (m) zip.file(nome, construir(await zip.file(nome).async('string'), specs[Number(m[1]) - 1]));
  }
  // Pastas como entradas do ZIP atrapalham abrir pelo OneDrive/SharePoint: remove só a entrada, nunca o conteúdo.
  for (const nome of Object.keys(zip.files)) if (zip.files[nome].dir) delete zip.files[nome];
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
