# Administração dos resultados

Publicação aprovada por Gustavo em 01/12/2026, após revisão no site separado de testes.

O ranking continua no GitHub Pages e usa a projeção pública do banco Supabase. A planilha original foi preservada como arquivo de origem, mas não é mais a fonte de atualizações do ranking. Não copiar o banco ou a autenticação simplificada da versão de testes para produção.

## Acesso

`admin.html` usa o mesmo login Google e a mesma sessão do site. O link só aparece quando `ranking_my_account` confirma `is_admin`; a página verifica `ranking_is_admin` antes de carregar os dados. A Edge Function `ranking-admin` valida a sessão e o cargo em cada requisição. As funções de banco também verificam a tabela privada de administradores. Não usar metadados editáveis pelo usuário para autorizar acesso.

As tabelas `ranking_private.result_revisions` e `result_publication` têm RLS habilitado, não são expostas na API e não concedem acesso direto a visitantes ou jogadores. Somente a projeção de temporadas/CSV é pública. O arquivo original, importações e histórico administrativo ficam privados. Não há chaves secretas no navegador.

## Operação

- CSV Bandai com revisão de nomes, número de membro, vitórias e campeão. Data informada pelo administrador porque não consta no CSV.
- Correções por célula, cancelamento reversível de torneio, atualização do Bandai, criação e encerramento de temporada, exportação e restauração de versões.
- Cada gravação é atômica, cria uma versão e atualiza a projeção pública. Conflitos de edição são rejeitados por revisão e bloqueio transacional.
- Novos jogadores são adicionados ao catálogo de vínculos; contas, fotos e bandos existentes são preservados.

## Recompensas

Mínimo de **7 participantes**, inclusive. Torneios menores continuam registrados com todas as vitórias e o campeão, mas não geram vitórias computadas nem bônus. A partir de OP18 vale o melhor resultado da dupla quarta/domingo, preservando ambos os bônus se houver dois títulos em torneios válidos. X antigo permanece desconhecido, não é convertido em zero.

Na migração foram conferidos 57 torneios e 84 identidades em quatro temporadas. Os lançamentos de OP16 em 11/07/2026 (5 participantes) e OP15 em 05/04/2026 (3) estavam incluídos nos totais. Suas contribuições foram descontadas, mantendo os registros e os títulos históricos. Totais e planilha originais estão arquivados no estado administrativo para conferência. OP18 permanece com 74.400.000 berries.

## Código e verificação

- `admin-domain.mjs`: importação e regras, compartilhado entre interface e servidor.
- `admin-publication.mjs`: projeção pública sem dados administrativos.
- `ranking-admin.edge.ts`: fonte da Edge Function implantada `ranking-admin`; imports relativos dos dois módulos acima, JWT obrigatório.
- `ranking-admin.schema.sql`: migração `ranking_admin_results`, também mantida no checkout em `supabase/migrations/20261201173658_ranking_admin_results.sql`.
- `ranking-source.js`: consulta pública; `admin-auth.mjs`: autenticação e transporte administrativo.

Validação: `node --test *.test.cjs admin-rules.test.mjs`. Consultas transacionais verificaram acesso do administrador, bloqueio de jogador comum, bloqueio de escrita com revisão antiga e rollback dos testes. API pública foi testada com visitantes; APIs privadas retornam 401 sem sessão. A prévia visual conferiu o histórico inelegível, a grade administrativa e o bloqueio por URL direta.

Não publicar `output/`, fixtures, backups, CSVs originais ou dados de sessão. Futuras mudanças continuam sendo testadas separadamente antes de promoção autorizada.

## Modo TV

A apresentação aprovada na cópia de testes foi promovida em 02/12/2026. Acesse **Administração → Modo TV** ou `tv.html`. Usa a conta Google existente; `tv-access.mjs` confirma o usuário no Auth e o cargo com `ranking_is_admin` antes de carregar e a cada atualização. Jogadores comuns não podem iniciar a apresentação. Encerrar a sessão interrompe a apresentação e invalida respostas pendentes. Os resultados exibidos continuam sendo dados públicos; nenhum histórico administrativo ou credencial é incluído nos slides.

É possível selecionar recompensas da temporada, recompensas eternas, bandos e títulos da última temporada encerrada, com intervalo de 10 a 60 segundos. A publicação oficial é consultada a cada minuto, preservando as regras de elegibilidade e o cálculo de cada temporada. Fotos, apelidos e emblemas vêm das projeções públicas já utilizadas no ranking. Falhas ao consultar resultados mantêm a última atualização completa identificada na tela. Alterações no banco e na planilha não são realizadas pelo modo TV.

Iniciar apresentação solicita tela cheia. Se o navegador impedir, use F11. Espaço pausa, as setas mudam a tela e Esc sai da apresentação. A prevenção de suspensão da tela depende do suporte do navegador; mantenha a TV e o computador ligados.

Validação: `node --test *.test.cjs admin-rules.test.mjs tv-access.test.mjs` (44 testes). A suíte cobre o bloqueio sem login, jogador sem cargo administrativo, revogação do cargo, logout com resposta pendente, separação entre recompensas atuais/eternas e títulos passados, além das regras existentes de mínimo de sete jogadores.
