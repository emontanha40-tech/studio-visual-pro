// Fábrica Adobe: inventário de um projeto do After Effects.
// Lista composições e camadas (nome, tipo, texto atual, fonte de mídia) num JSON ao lado do .aep,
// para montar a receita com os nomes reais. Só lê: não altera nem salva o projeto.
// Uso: AfterFX.exe -r "C:\Estudio\tools\fabrica\inventario.jsx" com o projeto aberto,
// ou Arquivo > Scripts > Executar arquivo de script.
(function () {
  var proj = app.project;
  if (!proj || !proj.file) { alert('Abra o projeto (.aep) antes de rodar o inventário.'); return; }

  function esc(s) {
    s = String(s);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i), n = s.charCodeAt(i);
      if (c === '"' || c === '\\') out += '\\' + c;
      else if (n < 32) out += '\\u' + ('0000' + n.toString(16)).slice(-4);
      else out += c;
    }
    return '"' + out + '"';
  }
  function tipo(l) {
    if (l instanceof TextLayer) return 'texto';
    if (l instanceof CameraLayer) return 'camera';
    if (l instanceof LightLayer) return 'luz';
    if (l instanceof ShapeLayer) return 'forma';
    if (l instanceof AVLayer) {
      var s = l.source;
      if (s instanceof CompItem) return 'precomp';
      if (s && s.mainSource instanceof SolidSource) return 'solido';
      if (s && s.mainSource instanceof FileSource) return s.hasVideo && s.duration > 0 && !s.mainSource.isStill ? 'video' : (s.hasAudio && !s.hasVideo ? 'audio' : 'imagem');
      return 'av';
    }
    return 'outro';
  }

  var comps = [];
  for (var i = 1; i <= proj.numItems; i++) {
    var it = proj.item(i);
    if (!(it instanceof CompItem)) continue;
    var camadas = [];
    for (var j = 1; j <= it.numLayers; j++) {
      var l = it.layer(j), t = tipo(l), extra = '';
      if (t === 'texto') { try { extra = ',"texto":' + esc(l.property('Source Text').value.text); } catch (e) {} }
      if (l.source && l.source.name) extra += ',"fonte":' + esc(l.source.name);
      camadas.push('{"indice":' + j + ',"nome":' + esc(l.name) + ',"tipo":"' + t + '","ativa":' + (l.enabled ? 'true' : 'false') + extra + '}');
    }
    comps.push('{"nome":' + esc(it.name) + ',"largura":' + it.width + ',"altura":' + it.height +
      ',"duracaoSeg":' + Math.round(it.duration * 100) / 100 + ',"fps":' + it.frameRate +
      ',"camadas":[' + camadas.join(',') + ']}');
  }
  var json = '{"projeto":' + esc(proj.file.name) + ',"composicoes":[' + comps.join(',') + ']}';
  var f = new File(proj.file.fsName.replace(/\.aep$/i, '') + '.inventario.json');
  f.encoding = 'UTF-8';
  if (!f.open('w')) { alert('Sem permissão para gravar. Ative em Preferências > Script e Expressões.'); return; }
  f.write(json); f.close();
  if (app.isUISuppressed !== true) alert('Inventário salvo em:\n' + f.fsName);
})();
