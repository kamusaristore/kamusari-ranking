# Kamusari · One Piece Ranking

Site estático publicado em https://kamusaristore.github.io/kamusari-ranking/.

## Dados

`app.js` declara a planilha pública e os IDs das três temporadas. A leitura usa exportação CSV para preservar todas as colunas de datas, consultadas a cada minuto enquanto a página está visível. A leitura do ranking não exige API key e não usa dados de demonstração. Em caso de falha, os últimos dados consultados são mantidos com aviso; no primeiro acesso, aparece a opção de tentar novamente.

`ranking-data.js` separa as regras de leitura da interface:

- Recompensa, total oficial e título vêm da planilha; o site não os altera.
- Parte inteira de um lançamento = vitórias computadas. Décimos = bônus de campeão.
- X = descartado; vazio = sem lançamento; zero numérico = resultado registrado.
- Somente cabeçalhos de datas válidas entram no histórico. A coluna ANULADO é ignorada.
- O gráfico soma os lançamentos. Se essa soma não corresponder ao total oficial, o perfil informa a diferença.
- A planilha determina o descarte semanal; o site não escolhe outro resultado automaticamente.

Perfis podem ser compartilhados com `?temporada=op17&jogador=ARKROS`. São exibidos em um diálogo acessível com fechamento por Escape, filtros por tipo de resultado e histórico agrupado por semana.

## Desenvolvimento

Sem etapa de build:

```sh
python -m http.server 5184 --bind 127.0.0.1
node --test ranking-data.test.cjs
```

Os testes de regras usam dados sintéticos. O teste opcional de regressão sobre exportações reais é executado quando os arquivos `op15.csv`, `op16.csv` e `op17.csv` estiverem em `../op-ranking-fixtures/`.

Arquivos publicados: `index.html`, `styles.css`, `app.js`, `ranking-data.js` e `kamusari.png`. O logo foi extraído do site anterior. Manter os IDs das abas e o ano de cada temporada ao adicionar novas edições.

## Identidade visual

`characters.js` mantém uma coleção finita de dez personagens, escolhidos pela proximidade da recompensa em berries. As faixas usam os maiores resultados históricos das temporadas como referência. O valor do ranking nunca é alterado pelo retrato. Fontes de imagens e das recompensas históricas estão em `ART-SOURCES.md`.

Publicar também `characters.js` e os arquivos `op-*.jpg` usados pela coleção e pelos fundos. A interface para jogadores apresenta vitórias, conquistas e berries; a estrutura da planilha permanece apenas neste documento técnico.

## Recompensas eternas

A aba `?visao=eternas` soma as recompensas oficiais de OP15, OP16 e OP17. O perfil `?visao=eternas&jogador=ARKROS` mostra o acumulado por temporada, estatísticas da carreira e acesso ao histórico original de cada edição. Novas temporadas passam a entrar no legado quando adicionadas a `SEASONS` em `app.js`; manter as anteriores na lista.

`career-data.js` agrega sem modificar os registros de origem. As identidades são comparadas por nome normalizado, com aliases somente quando confirmados pelo organizador. Gustavo confirmou em 30/11/2026: BERNARDO e BERNARDO ARINSTON são a mesma pessoa; JOCA e JOCARVAL são pessoas diferentes. Uma temporada com cadastro mas sem resultados não conta como jogada. Um resultado zero registrado conta como participação.

Empates no total usam conquistas de campeão e depois ordem alfabética. O total nunca é apresentado a partir de um carregamento incompleto: se qualquer temporada falhar, permanece o último conjunto completo da sessão ou aparece um aviso para tentar novamente.

Validar com `node --test ranking-data.test.cjs career-data.test.cjs`. Publicar também `career-data.js`. A revisão da escala visual dos personagens permanece adiada, conforme solicitado.


## Contas dos jogadores

O botão **Entrar** usa Google OAuth com PKCE e Supabase. O visitante pode consultar tudo sem conta. Após entrar, ele busca sua identidade no catálogo e pede o vínculo; a loja aprova em **Minha conta → Cadastros da liga**. Somente então pode alterar seu apelido público e sua foto. A identidade canônica, os links compartilhados e os resultados das temporadas permanecem os mesmos.

`accounts.js` implementa cadastro, aprovação, personalização e logout; `profile-data.js` aplica somente os campos públicos ao ranking. `account-config.js` contém apenas a URL e uma chave **publishable**, destinada ao navegador. Não colocar Client Secret, service_role ou chaves secretas nesses arquivos. O segredo Google está no provedor do Supabase. A biblioteca oficial vendorizada em `vendor/` tem versão e integridade registradas em `vendor/manifest.json`.

A arquitetura e a manutenção estão em `supabase/SETUP.md`. As migrações ficam em `supabase/migrations/` e os testes de autorização em `supabase/tests/player_accounts.sql`. `privacidade.html` descreve o tratamento dos dados do cadastro.

Validação: `node --test ranking-data.test.cjs career-data.test.cjs profile-data.test.cjs`. O ranking permanece utilizável quando o serviço de perfis falha. A troca de apelido nunca modifica a identidade usada nas recompensas eternas.
