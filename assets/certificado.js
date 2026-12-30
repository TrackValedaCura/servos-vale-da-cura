/* Certificado do Training Day em PDF, no modelo da coordenação (842,88 x 595,92 pontos). Carregado só quando alguém baixa. */
window.certificadoPdf = function (nomes, { data, horas }) {
  const A = window.CERT_ARTE, W = 842.88, H = 595.92, d = new window.jspdf.jsPDF({ unit: "pt", format: [W, H], orientation: "landscape", compress: true });
  Object.keys(A.fontes).forEach((k) => { d.addFileToVFS(k + ".ttf", A.fontes[k]); d.addFont(k + ".ttf", k, "normal"); });
  const AZUL = "#062c43", OURO = "#c8902a", LARANJA = "#f7a23a", CREME = "#f3eee3", BRANCO = "#eeede4";
  const t = (f, tam, cor, x, y, s, o) => { d.setFont(f, "normal"); d.setFontSize(tam); d.setTextColor(cor); d.text(s, x, y, o); return x + d.getTextWidth(s); };
  const cx = (x, y, w, h, c) => { d.setFillColor(c); d.rect(x, y, w, h, "F"); };
  /* Texto em duas cores, com quebra de linha. partes: [cor, texto] */
  const corrido = (partes, x, y, larg, tam, alt) => {
    d.setFont("osw6", "normal"); d.setFontSize(tam); let px = x;
    partes.forEach(([c, s]) => (s.match(/\S+ ?/g) || []).forEach((p) => { if (px > x && px + d.getTextWidth(p.trimEnd()) > x + larg) { px = x; y += alt; } px = t("osw6", tam, c, px, y, p); }));
  };
  nomes.forEach((nome, i) => {
    if (i) d.addPage([W, H], "landscape");
    cx(0, 0, W, H, CREME);
    d.setDrawColor(OURO); d.setLineWidth(2.25); d.roundedRect(12.4, 11.6, 819, 572.3, 12, 12, "S");
    t("mont", 40.5, "#e07f12", t("mont", 40.5, AZUL, 231.8, 64.5, "Track "), 64.5, "Vale da Cura");
    cx(0, 112.5, W, 283.5, AZUL); cx(0, 112.5, W, 3, OURO); cx(0, 393, W, 3, OURO);
    d.setFillColor(CREME); d.roundedRect(53.25, 97.5, 255, 307.5, 10.5, 10.5, "F"); d.setFillColor(OURO); d.roundedRect(56.25, 100.5, 249, 301.5, 7.5, 7.5, "F");
    d.addImage(A.escudo, "JPEG", 75.74, 112.49, 209.97, 277.46, "escudo", "FAST");
    d.setCharSpace(2.9); t("cinzel", 48, LARANJA, 398.1, 169.5, "CERTIFICADO"); d.setCharSpace(0);
    cx(422.25, 185.25, 315, 1.5, LARANJA);
    t("osw6", 21, LARANJA, 353.2, 225, "Certificamos que");
    /* Nome comprido diminui até caber na faixa */
    const n = nome.normalize("NFC").replace(/[^\x20-\x7e\xa0-\xff’–]/g, ""); let tam = 37.5; d.setFont("vibes", "normal"); d.setFontSize(tam); const l = d.getTextWidth(n); if (l > 455) tam *= 455 / l;
    t("vibes", tam, "#ffffff", 353.2, 263.2, n);
    corrido([[BRANCO, "concluiu com êxito o Training Day – "], [LARANJA, "Track Vale da Cura "], [BRANCO, "com carga "], [LARANJA, `horária de ${horas} ${horas === 1 ? "hora" : "horas"}.`]], 353.2, 303.8, 425, 21, 28.4);
    t("pop", 18, OURO, 766.5, 367.5, "AHU");
    t("vibes", 33, AZUL, 421.9, 467.2, "Isaque L L Flores", { align: "center" });
    cx(279.75, 480, 285, 1.5, AZUL);
    t("pop", 14.25, AZUL, 421.9, 501.8, "Assinatura do Diretor", { align: "center" });
    const pe = "BOA VISTA / RR  ·  " + data.split("-").reverse().join("/"); d.setFont("osw5", "normal"); d.setFontSize(12.75); const e = 3.8, lp = d.getTextWidth(pe) + e * (pe.length - 1);
    d.setCharSpace(e); t("osw5", 12.75, "#8a6420", 420 - lp / 2, 566.2, pe); d.setCharSpace(0);
  });
  return d;
};
