# Pré-inscrição de Servos · TOP 2034 · Track Vale da Cura

Dois endereços:

| Página | Para quem | Arquivo |
|---|---|---|
| **Pré-inscrição** | link enviado aos legendários | `index.html` |
| **Painel de seleção** | só coordenadores (com login) | `painel.html` |

Enquanto o banco não estiver configurado, tudo funciona em **modo demonstração** (os dados ficam no navegador de quem testa). No painel, o botão "Gerar inscrições de exemplo" mostra como fica com gente inscrita.

---

## Colocar no ar (uns 20 minutos, tudo grátis)

### 1. Banco de dados (Supabase)
1. Crie uma conta em **supabase.com** e clique em **New project** (região: São Paulo).
2. No menu lateral, abra **SQL Editor**, cole todo o conteúdo de `supabase.sql` e clique em **Run**.
3. **Código de acesso do painel (o mesmo para todos os coordenadores):** em **Authentication → Users → Add user → Create new user**:
   - E-mail: `painel@coordenacao-top.app` (o mesmo de `PAINEL_EMAIL` no `config.js`)
   - Senha: o **código** que você vai passar aos coordenadores. Use pelo menos 8 caracteres misturando letras e números (ex.: `VALE2034aguia`).
   - Marque **Auto Confirm User**.
4. Em **Authentication → Sign In / Providers**, desligue **"Allow new users to sign up"**, para ninguém criar outra conta.
5. **Para trocar o código** (por exemplo, se vazar), rode no SQL Editor:
   ```sql
   update auth.users set encrypted_password = crypt('NOVO-CODIGO-AQUI', gen_salt('bf'))
   where email = 'painel@coordenacao-top.app';
   -- desconecta todo mundo que já estava dentro:
   delete from auth.sessions
   where user_id = (select id from auth.users where email = 'painel@coordenacao-top.app');
   ```
6. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.

### 2. Ligar o site ao banco
Abra `config.js` e cole os dois valores:
```js
SUPABASE_URL: "https://xxxx.supabase.co",
SUPABASE_ANON_KEY: "eyJhbGciOi...",
```
(A chave "anon" pode ficar no site, ela é pública. A segurança vem das regras do `supabase.sql`: o público só consegue **enviar**; só quem está na lista de coordenadores consegue **ver e selecionar**.)

Em `config.js` você também muda o nome do evento, a data, um prazo para fechar as inscrições automaticamente e as áreas.

### 3. Publicar (Netlify)
1. Entre em **app.netlify.com/drop**.
2. Arraste a pasta `site-legendarios` inteira para a página.
3. Pronto: você recebe um link tipo `https://algum-nome.netlify.app`. Em **Site configuration → Change site name** dá para trocar para algo como `servos-valedacura.netlify.app`.

- Link para os legendários: `https://seu-site.netlify.app`
- Link para os coordenadores: `https://seu-site.netlify.app/painel.html`

Para atualizar algo depois, é só arrastar a pasta de novo em **Deploys**.

---

## Como os coordenadores entram
- Abrem `.../painel.html`, digitam **o próprio nome**, escolhem **a sua área** (ou "Coordenação geral") e o **código de acesso** que você passou. A área pode ser trocada depois no topo do painel.
- O nome fica registrado em cada seleção ("Selecionado em Segurança por João"), para todos saberem quem escolheu quem.
- O aparelho fica lembrado: não precisa digitar de novo até tocar em **Sair**.
- O botão **Histórico** mostra quem entrou no painel e quem alterou o quê (seleções, mudanças de área, documentos, observações, exclusões e exportações), com data e hora.

## Como os coordenadores usam o painel
- **Minha equipe** (abre primeiro): só quem o coordenador selecionou para a área dele, com a contagem, WhatsApp, igreja e pastor, e os documentos (certificados, áudios e exames) para marcar com um toque. Mostra quantos já estão com a documentação completa e quantos têm pendências.
- **Aguardando**: todos os coordenadores veem quem ainda não foi selecionado por nenhuma área. Quem escolheu a sua área aparece primeiro, e o botão **Selecionar** já coloca a pessoa na sua equipe.
- **Baixar equipe de [área]** (Excel): o botão mostra o nome da sua área (ex.: "Baixar equipe de ADM") e baixa só quem foi selecionado para ela, com todos os dados: CPF, WhatsApp clicável, idade, igreja, pastor, esposa/mãe, histórico, documentos (Recebido em verde, Falta em vermelho), quem selecionou e observações. A planilha vem com título laranja, cabeçalho em destaque, linhas alternadas e filtro.
- Pelo menu do mesmo botão dá para baixar a equipe de **qualquer outra área** (Logística, Louvor...), a lista de quem está **Aguardando seleção** ou a **Planilha completa** (resumo + uma aba por área + todos).
- **Números do topo**: total de pré-inscritos, selecionados, aguardando e participantes que estão sendo trazidos.
- **Equipes por área**: o número grande é quantos já foram selecionados na área; embaixo, quantos escolheram como 1ª e 2ª opção. Toque numa área para filtrar.
- Com uma área filtrada, aparece o botão **Selecionar** em cada linha. Se a pessoa já estiver em outra área, o botão mostra "Em Segurança", por exemplo; clicar traz ela para a área atual.
- **Disponíveis de outras áreas**: com uma área filtrada, no fim da lista aparecem também os inscritos que escolheram outras áreas e ainda **não foram selecionados por ninguém** (etiqueta "Disponível · não escolheu Segurança"). Qualquer coordenador pode chamar essas pessoas para a sua área, e o histórico registra "(fora das opções)".
- Clicando no nome abre a ficha completa: escolher área, chamar no WhatsApp, marcar documentos recebidos (certificados e áudios) e anotar observações.
- Tudo atualiza **em tempo real** para todos os coordenadores (indicador verde "Ao vivo").

## Inscrições duplicadas (CPF)
- O formulário pede **CPF** (com conferência dos dígitos) no 1º passo. Se o CPF ou o WhatsApp já tiver pré-inscrição, a pessoa vê na hora: "Já existe uma pré-inscrição com este CPF... fale com a coordenação" e não consegue enviar de novo.
- O bloqueio também está no banco (CPF e WhatsApp únicos), então nem enviando por fora dá para duplicar. Isso vem do arquivo `supabase-cpf.sql`, rodado uma vez no SQL Editor do Supabase (já incluído no fim do `supabase.sql`).
- Quem quiser trocar de área fala com a coordenação, que muda a seleção no painel.
- No painel, inscrições antigas repetidas (mesmo CPF, WhatsApp ou nome) aparecem com **⚠ Repetida**; abra a ficha, confira e exclua a que sobrar. O CPF aparece na ficha, na busca e nas planilhas.

## Prazo das inscrições (abrir e encerrar)
- No painel, o botão **Inscrições abertas / encerradas** (no topo) abre a tela de controle.
- **Prazo automático**: as inscrições fecham sozinhas na data e hora escolhidas (horário de Boa Vista). Para o TOP 2034, o prazo é **28/02/2027 às 23:59**.
- **Encerrar inscrições agora** / **Reabrir inscrições**: fecha ou abre na hora. Se o prazo já passou, reabrir tira o prazo; defina uma nova data se quiser.
- A trava está no banco (tabela `configuracao`, arquivo `supabase-prazo.sql`): depois do prazo, ninguém consegue enviar, nem por fora do site. O formulário mostra "Inscrições encerradas".

## Próximo TOP (reaproveitar o site)
1. Depois do evento, no painel: **Inscrições** → **Zerar para o próximo TOP…**. O painel baixa a planilha completa, guarda uma cópia de tudo no banco (tabela `arquivo`) e esvazia inscrições e histórico. É preciso digitar ZERAR para confirmar.
2. Na mesma tela, troque o nome do evento, a data e o prazo, e clique em **Salvar prazo e evento**.
3. Reabra as inscrições. O mesmo link do formulário serve para o novo TOP.

## Conexão e internet fraca (20/12)
- As bibliotecas (Supabase e planilha Excel) ficam dentro do site, em `assets/vendor/`. O site não depende mais do jsdelivr.
- Com o banco configurado, o site publicado **nunca** entra em modo demonstração. Se não conseguir conectar, mostra "Sem conexão" e não finge que enviou.
- A inscrição é enviada inteira, de uma vez, só no último passo. Com internet fraca o site tenta 3 vezes; se não der, mostra "Sua pré-inscrição ainda NÃO foi enviada" com o botão "Tentar enviar de novo" (os dados continuam preenchidos).
- Permissões do banco: `supabase-permissoes.sql` (público só envia inscrição e lê a configuração do evento).

## Consultar minha inscrição (20/12)
- `consulta.html`: o legendário digita o número de legendário e a data de nascimento e vê se já foi selecionado (e para qual equipe) ou se ainda está aguardando. Usa a função `consultar_inscricao` do banco, que devolve só a situação, sem dados pessoais.
- O painel também carrega áreas extras da tabela `areas_internas` (só coordenadores logados conseguem ler). Ver `supabase-areas-consulta.sql`.

## Plataforma do TOP (triagem, controle do ADM e cronograma)

`index.html` passa a ser a página inicial e o formulário fica em `inscricao.html`. A equipe entra pelo cadeado.

1. `supabase-plataforma.sql`: cria tabelas, permissões e a pasta privada de exames. Só acrescenta, não muda o site atual.
2. `supabase-plataforma-virada.sql`: rodar no dia da troca. Fecha a santificação para quem não foi autorizado.
3. O primeiro acesso (coordenador do movimento) é cadastrado direto no banco. Os outros, na aba Autorizados.
4. O ADM entra sem a senha da coordenação, com número e nascimento ou CPF. Para isso, ligar "Allow anonymous sign-ins" no Supabase (Authentication > Sign In / Providers). A sessão só ganha acesso depois da conferência no banco.

Conteúdo do cronograma e dados de pessoas ficam só no banco, nunca neste repositório. A pasta `testes` usa pessoas inventadas.
