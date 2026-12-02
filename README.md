# Kamusari · One Piece Ranking

Site estático publicado em https://kamusaristore.github.io/kamusari-ranking/.

## Dados

Desde 01/12/2026, a fonte dos resultados é o banco da liga. Administradores importam CSVs Bandai e fazem correções em `admin.html`; visitantes consultam uma projeção pública, atualizada a cada minuto. A planilha original está preservada como arquivo da migração. Regras atuais, acesso, implantação e conferência estão em [ADMINISTRACAO.md](ADMINISTRACAO.md).

`ranking-data.js` separa as regras de leitura da interface:

- Recompensa, total oficial e título vêm da projeção do banco, calculada no servidor.
- Parte inteira de um lançamento = vitórias computadas. Décimos = bônus de campeão.
- X = descartado; vazio = sem lançamento; zero numérico = resultado registrado.
- Somente cabeçalhos de datas válidas entram no histórico. A coluna ANULADO é ignorada.
- O gráfico soma os lançamentos. Se essa soma não corresponder ao total oficial, o perfil informa a diferença.
- OP15–OP17 preservam os descartes X da origem. Na OP18, o histórico registra ambos os dias, conta o maior número de vitórias de quarta até domingo e soma todos os bônus de campeão de torneios válidos. Torneios com menos de 7 participantes ficam no histórico sem gerar recompensa.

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

Todos os jogadores usam Chopper como foto inicial. Uma foto de perfil aprovada substitui esse padrão; em caso de falha no carregamento, a interface volta ao Chopper. Não há associação de personagens por valor da recompensa.

O topo usa uma cena de Luffy em Wano. Os títulos mantêm a composição anterior com Roger, Shanks e Mihawk discretos ao fundo, usando restaurações dos retratos originais. Publicar `op-chopper.jpg`, `op-wano-hero.png`, `op-roger-restored.png`, `op-shanks-restored.png` e `op-mihawk-restored.png`. Os retratos foram restaurados com image_gen; enquadramentos e degradês são feitos em CSS. Fontes em `ART-SOURCES.md`.

## Recompensas eternas

A aba `?visao=eternas` soma as recompensas oficiais de OP15, OP16, OP17 e OP18. O perfil `?visao=eternas&jogador=ARKROS` mostra o acumulado por temporada, estatísticas da carreira e acesso ao histórico original de cada edição. Novas temporadas passam a entrar no legado quando adicionadas a `SEASONS` em `app.js`; manter as anteriores na lista.

`career-data.js` agrega sem modificar os registros de origem. As identidades são comparadas por nome normalizado, com aliases somente quando confirmados pelo organizador. Gustavo confirmou em 30/11/2026: BERNARDO e BERNARDO ARINSTON são a mesma pessoa; JOCA e JOCARVAL são pessoas diferentes. Uma temporada com cadastro mas sem resultados não conta como jogada. Um resultado zero registrado conta como participação.

Empates no total usam conquistas de campeão e depois ordem alfabética. O total nunca é apresentado a partir de um carregamento incompleto: se qualquer temporada falhar, permanece o último conjunto completo da sessão ou aparece um aviso para tentar novamente.

Validar com `node --test ranking-data.test.cjs career-data.test.cjs`. Publicar também `career-data.js`.


## Contas dos jogadores

O botão **Entrar** usa Google OAuth com PKCE e Supabase. O visitante pode consultar tudo sem conta. Após entrar, ele busca sua identidade no catálogo e pede o vínculo; a loja aprova pelo botão **Aprovações de vínculo**, em uma faixa no topo visível somente aos administradores. Somente então pode alterar seu apelido público e sua foto. A identidade canônica, os links compartilhados e os resultados das temporadas permanecem os mesmos.

`accounts.js` implementa cadastro, aprovação, personalização e logout; `profile-data.js` aplica somente os campos públicos ao ranking. `account-config.js` contém apenas a URL e uma chave **publishable**, destinada ao navegador. Não colocar Client Secret, service_role ou chaves secretas nesses arquivos. O segredo Google está no provedor do Supabase. A biblioteca oficial vendorizada em `vendor/` tem versão e integridade registradas em `vendor/manifest.json`.

A arquitetura e a manutenção estão em `supabase/SETUP.md`. As migrações ficam em `supabase/migrations/` e os testes de autorização em `supabase/tests/player_accounts.sql`. `privacidade.html` descreve o tratamento dos dados do cadastro.

Validação: `node --test ranking-data.test.cjs career-data.test.cjs profile-data.test.cjs`. O ranking permanece utilizável quando o serviço de perfis falha. A troca de apelido nunca modifica a identidade usada nas recompensas eternas.

Administradores veem o contador de vínculos pendentes antes das abas do ranking. O botão abre diretamente a fila, com filtros Pendentes, Aprovados e Todos. O contador é atualizado ao entrar, depois de cada ação, ao voltar à página e a cada minuto enquanto visível. A fila usa a função protegida existente `ranking_admin_claims`; nenhuma permissão de banco foi ampliada.
# Atualização de 01/12/2026

O cartaz do topo usa o modelo de impressão aprovado, preenchido com foto, apelido e recompensa atuais. Em Minha conta, jogadores vinculados podem escolher Pirata ou Marinha; a escolha aparece no perfil e na tabela, com símbolo e cores próprias, e não muda a pontuação. A arte de Wano tem degradê no topo, na lateral e embaixo, inclusive em monitores largos.

BRVT MESSI foi unificado com VT na planilha: 16/09 recebeu 2 vitórias; 20/09 passou a X por ser o menor resultado da semana. O vínculo existente de VT foi preservado e os dois apelidos foram adicionados ao catálogo de cadastro.



## Cartazes para impressão

Ao abrir qualquer jogador, **Baixar cartaz (JPEG)** gera o modelo WANTED com a foto pública, o apelido personalizado e a recompensa da temporada selecionada ou das recompensas eternas. Sem foto cadastrada, usa Chopper. Não altera o cadastro nem requer login.

`poster-export.js` compõe a imagem localmente no navegador, em 2480 × 3648 pixels, JPEG com qualidade 97% e densidade de impressão de 300 dpi (cerca de 21 × 30,9 cm; ajustar à página para A4). Texto é renderizado na resolução de saída; a nitidez da foto e da arte depende dos arquivos de origem. Usa CORS anônimo para fotos públicas; se a foto cadastrada falhar, informa o erro em vez de exportar silenciosamente outra imagem. O arquivo inclui o nome e a edição, para distinguir temporada e legado. Publicar o novo script junto do HTML.


## Bandos

Jogadores com vínculo aprovado podem criar um bando com nome e imagem em **Bandos → Meu bando** ou **Minha conta → Meu bando e convites**. Cada bando tem três vagas, incluindo o criador; convites pendentes reservam uma vaga. O convidado vê um aviso na página e deve aceitar para entrar. Uma identidade só pode integrar um bando por vez.

O criador pode alterar nome/imagem, cancelar convites, remover integrantes e encerrar o bando. Integrantes podem sair. O ranking dos bandos soma as recompensas oficiais dos integrantes atuais na temporada selecionada ou no legado; não registra pontos extras nem modifica o histórico individual. A formação é atual, inclusive ao consultar temporadas antigas. Nome e emblema aparecem junto ao jogador nas tabelas e no perfil.

`crew-data.js` calcula totais por identidade canônica; `crews.js` cuida da seção e do diálogo; `accounts.js` fornece a sessão existente e o upload. As consultas são atualizadas após mudanças, ao voltar à página e a cada minuto. Não enviar convites por email: eles ficam no próprio site. Aplicar a migração `player_crews` antes dos novos scripts.

Validação: 19 testes Node, testes transacionais em `supabase/tests/player_crews.sql`, fluxo local de criação/upload/convites/aceitação de três integrantes e conferência a 390 px. Os fixtures em `output/` são apenas locais e não devem ser publicados.


## Temporadas e paginação

As quatro temporadas usam os nomes e gids das abas atuais, com OP18 como padrão. Os campos e as datas são localizados pelo cabeçalho, incluindo Bandai, sem depender da posição das colunas. A leitura é somente de consulta; a organização da planilha é mantida pelo responsável.

As tabelas de temporada e recompensas eternas exibem até 20 jogadores por página, preservam a posição absoluta e retornam à primeira página ao buscar, filtrar ou trocar de temporada.

A seção de homenagens é fixa na última temporada encerrada (segunda entrada de `SEASONS`, cujo registro fica em ordem da mais nova para a mais antiga). Jogadores, títulos e recompensas são lidos da mesma temporada encerrada, independentemente do filtro do ranking ou da aba de recompensas eternas. Ao adicionar OP19 no início do registro, o quadro passa a mostrar OP18.

Os nomes dos três títulos abrem um diálogo com seus detentores por temporada encerrada. Cada nome abre o perfil daquela temporada. Perfis de temporada e de carreira exibem os títulos anteriores do jogador, usando Bandai ou aliases confirmados para a correspondência; a temporada em andamento não gera uma conquista passada. O quadro Melhor resultado foi retirado. `title-data.js` concentra essas regras, testadas em `title-data.test.cjs`.

O carregamento do arquivo histórico compartilha as consultas em andamento e o cache das temporadas. Falhas parciais são indicadas na seção afetada, sem apresentar um histórico incompleto como definitivo. A planilha continua somente sendo consultada.


A partir da OP18, o diário exibe o número real de vitórias de cada dia, inclusive do resultado não computado. O resultado usado na semana e os bônus aparecem identificados. A regra se aplica também às novas edições OP19 em diante. Um lançamento .2 que carrega dois títulos para a fórmula MAX não duplica o bônus já registrado no outro dia. Os totais oficiais da planilha permanecem a fonte da classificação.


## Navegação por abas

A navegação aprovada em 01/12/2026 está organizada em Ranking (página inicial), Recompensas eternas, Bandos, Títulos e Como funciona. Ranking mantém o topo e a classificação da temporada. As explicações e os cartões de apresentação ficam apenas em Como funciona.

`navigation-data.js` mantém links antigos de jogadores, temporadas, recompensas eternas e âncoras. `navigation.css` adapta as abas para computador e celular. Publicar esses arquivos junto com `app.js` e `index.html`. Login, aprovação de vínculo, edição de perfis e bandos continuam usando a integração existente.

Novas experiências devem ser aplicadas primeiro na cópia de testes `../kamusari-ranking-testes` (https://kamusari-ranking-testes.arkros.chatgpt.site/). A publicação no GitHub Pages requer revisão e pedido explícito de Gustavo. Nunca copiar a configuração que desativa contas, o adaptador somente de leitura ou os avisos de teste para produção.

## Apresentação na TV

O modo TV aprovado em 02/12/2026 fica em `tv.html`, com entrada pela administração. Alterna os maiores valores da temporada, recompensas eternas, bandos e homenagens da última temporada encerrada. Usa os dados oficiais de `RankingSource`, as fotos públicas e o login Google existente. A configuração permite escolher os conteúdos e o tempo de cada tela. Consulte `ADMINISTRACAO.md` para controles e verificação de acesso. A prévia permanece independente; nenhuma API ou base de testes é utilizada em produção.
