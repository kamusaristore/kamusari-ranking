(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PosterExport = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const WIDTH = 2480, HEIGHT = 3648;
  const INK = '#2b211c';

  // Canvas JPEG encoders usually tag images as 96 dpi. Set the physical print
  // density without re-encoding pixels or adding another lossy compression pass.
  function printDensity(bytes) {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('JPEG inválido.');
    const result = bytes.slice();
    for (let pos = 2; pos + 4 < result.length;) {
      if (result[pos] !== 0xff || result[pos + 1] === 0xda || result[pos + 1] === 0xd9) break;
      const size = (result[pos + 2] << 8) | result[pos + 3];
      if (size < 2 || pos + size + 2 > result.length) break;
      if (result[pos + 1] === 0xe0 && size >= 16 &&
          [0x4a, 0x46, 0x49, 0x46, 0].every((value, i) => result[pos + 4 + i] === value)) {
        result[pos + 11] = 1;
        result[pos + 12] = result[pos + 14] = 1;
        result[pos + 13] = result[pos + 15] = 44;
        return result;
      }
      pos += size + 2;
    }
    const jfif = new Uint8Array([255,224,0,16,74,70,73,70,0,1,1,1,1,44,1,44,0,0]);
    const tagged = new Uint8Array(bytes.length + jfif.length);
    tagged.set(bytes.subarray(0, 2)); tagged.set(jfif, 2); tagged.set(bytes.subarray(2), 20);
    return tagged;
  }
  function loadImage(src, label) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const timer = setTimeout(() => fail(), 20000);
      function fail() { clearTimeout(timer); img.onload = img.onerror = null; reject(new Error(`Não foi possível carregar ${label}. Tente novamente.`)); }
      img.crossOrigin = 'anonymous';
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = fail;
      img.src = src;
    });
  }
  function cover(ctx, img, x, y, width, height) {
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const sw = width / scale, sh = height / scale;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, width, height);
  }
  function lettering(ctx, text, x, y, size, width, stretch = false) {
    ctx.save(); ctx.font = `900 ${size}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const measured = ctx.measureText(text).width;
    ctx.translate(x, y); ctx.scale(stretch ? width / measured : Math.min(1, width / measured), 1);
    ctx.fillText(text, 0, 0); ctx.restore();
  }
  function brandFooter(ctx, paper, logo) {
    // Replace only the tiny placeholder copy with paper from the blank name
    // area. Feather the patch edges to retain the printed paper's texture.
    const patch = document.createElement('canvas');
    patch.width = 1344; patch.height = 226;
    const fill = patch.getContext('2d');
    fill.fillStyle = '#d6cbb8'; fill.fillRect(0, 0, patch.width, patch.height);
    fill.drawImage(paper, 98, 1110, 560, 94, 0, 0, patch.width, patch.height);
    fill.globalCompositeOperation = 'destination-in';
    for (const [x, y, w, h] of [[0, 0, patch.width, 0], [0, 0, 0, patch.height]]) {
      const fade = fill.createLinearGradient(x, y, w, h);
      const edge = 10 / (w || h);
      fade.addColorStop(0, 'transparent'); fade.addColorStop(edge, '#000');
      fade.addColorStop(1 - edge, '#000'); fade.addColorStop(1, 'transparent');
      fill.fillStyle = fade; fill.fillRect(0, 0, patch.width, patch.height);
    }
    ctx.drawImage(patch, 98, 1378, 560, 94);

    // Match the poster's ink while preserving the logo's transparent shape.
    const width = 320, height = width * logo.naturalHeight / logo.naturalWidth;
    const stamp = document.createElement('canvas');
    stamp.width = Math.ceil(width * WIDTH / 1034);
    stamp.height = Math.ceil(height * HEIGHT / 1521);
    const ink = stamp.getContext('2d');
    ink.drawImage(logo, 0, 0, stamp.width, stamp.height);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = INK; ink.fillRect(0, 0, stamp.width, stamp.height);
    ctx.drawImage(stamp, 112, 1425 - height / 2, width, height);
  }
  async function create({ name, bounty, avatar }) {
    if (!Number.isFinite(bounty) || bounty < 0) throw new Error('Aguarde a recompensa carregar antes de gerar o cartaz.');
    const [paper, photo, logo] = await Promise.all([
      loadImage('wanted-template.png', 'o modelo do cartaz'),
      loadImage(avatar || 'op-chopper.jpg', 'a foto do jogador'),
      loadImage('kamusari-horizontal.png', 'a logo da Kamusari')
    ]);
    const canvas = document.createElement('canvas'); canvas.width = WIDTH; canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Não foi possível preparar a imagem neste navegador.');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.scale(WIDTH / 1034, HEIGHT / 1521);
    ctx.fillStyle = '#d6cbb8'; ctx.fillRect(0, 0, 1034, 1521);
    ctx.drawImage(paper, 0, 0, 1034, 1521);
    cover(ctx, photo, 1034 * .0938, 1521 * .2104, 1034 * .8172, 1521 * .4252);
    ctx.fillStyle = INK;
    const nickname = name.toLocaleUpperCase('pt-BR');
    lettering(ctx, nickname, 517, 1218, Math.min(136, 1220 / Math.max(nickname.length, 1)), 780);
    lettering(ctx, bounty.toLocaleString('pt-BR', { maximumFractionDigits: 0 }), 542, 1343, 104, 560, true);
    brandFooter(ctx, paper, logo);
    const jpeg = await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Não foi possível gerar o JPEG.')), 'image/jpeg', .97));
    return new Blob([printDensity(new Uint8Array(await jpeg.arrayBuffer()))], { type: 'image/jpeg' });
  }
  function filename(name, edition) {
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 80) || 'jogador';
    return `cartaz-${slug.toLowerCase()}-${edition}.jpg`;
  }
  return { create, filename, printDensity, WIDTH, HEIGHT };
});
