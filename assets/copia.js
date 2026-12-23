/* Última lista vista neste aparelho, para consultar sem internet. Só para ler: gravar precisa de sinal.
   Fica sem CPF e sem e-mail, vale 7 dias, só para quem entrou neste aparelho, e some quando a pessoa sai.
   A triagem não usa isto: resposta de saúde e exame nunca ficam guardados aqui. */
(function () {
  const NOMES = ["controle", "selecao"], VALE = 7 * 864e5, chave = (n) => "top_copia_" + n;
  const quem = () => { try { return localStorage.getItem("top_id") || ""; } catch (x) { return ""; } };
  const tira = (l) => l.map((x) => { const o = { ...x }; delete o.cpf; delete o.email; return o; });
  const semRede = (x) => !!x && (x.rede || x.offline || (!x.code && /fetch|network|abort|timeout|load failed/i.test(x.message || "")));
  window.Copia = {
    semRede,
    le(n) { try { const c = JSON.parse(localStorage.getItem(chave(n))); return c && c.de === quem() && Date.now() - c.q < VALE ? c : null; } catch (x) { return null; } },
    guarda(n, lista, extra) { try { localStorage.setItem(chave(n), JSON.stringify({ q: Date.now(), de: quem(), lista: tira(lista), extra })); } catch (x) { console.warn(x); } },
    apaga() { NOMES.forEach((n) => { try { localStorage.removeItem(chave(n)); } catch (x) { /* sem armazenamento */ } }); },
    /* Pede ao servidor; sem sinal, ou com sinal fraco demais, devolve a cópia com a hora em que foi feita. */
    async busca(n, pede) {
      const c = this.le(n), certo = (r) => { this.guarda(n, r.lista, r.extra); return r; };
      if (!c) return certo(await pede());
      if (navigator.onLine === false) return { ...c, em: c.q };
      let t;
      try { return await Promise.race([pede().then(certo), new Promise((_, no) => { t = setTimeout(() => no(new Error("timeout")), 8000); })]); }
      catch (x) { if (semRede(x)) return { ...c, em: c.q }; if (x.code === "42501" || x.code === "28000") this.apaga(); throw x; }
      finally { clearTimeout(t); }
    },
    aviso(em) {
      const d = new Date(em), z = (v) => String(v).padStart(2, "0");
      return `Sem internet. Esta é a lista de ${z(d.getDate())}/${z(d.getMonth() + 1)}, às ${z(d.getHours())}:${z(d.getMinutes())}. Para gravar mudanças, precisa de sinal.`;
    }
  };
})();
