# Cadastro de jogadores

O site público continua em https://kamusaristore.github.io/kamusari-ranking/.
Login e perfil publicados pelo botão **Entrar / Minha conta**.

## Infraestrutura criada em 30/11/2026

- Organização Supabase: Kamusari (`fuuifkarpwhcogfksbzp`).
- Projeto dedicado: Kamusari Jogadores (`innrdxfmkouavlujbgrf`), São Paulo.
- Custo informado pela ferramenta ao criar: US$ 0/mês.
- Migração `player_accounts` aplicada.
- Catálogo inicial: 85 identidades das três temporadas, em `player-catalog.json`.
- BERNARDO e BERNARDO ARINSTON compartilham identidade. JOCA e JOCARVAL continuam separados.
- Administrador inicial: conta Google do proprietário, verificada pelo provedor antes de ser promovida. Nenhum mecanismo de “primeiro usuário vira admin”.
- `tests/player_accounts.sql` passou na base nova; toda a transação de teste foi revertida.

## Contrato de acesso

O Google autentica. A loja aprova o vínculo entre conta e identidade do ranking.
Nenhuma função deste banco escreve pontuações, títulos ou resultados da planilha.
Os jogadores só podem editar apelido e fotografia depois de aprovados.
As restrições únicas garantem uma conta por jogador e um jogador por conta.
O apelido público é separado da identidade canônica, preservando links e histórico.

Tabelas privadas ficam em `ranking_private`, sem acesso direto dos papéis do navegador.
As funções de API têm `search_path` vazio e verificam a identidade/administrador no servidor.
O catálogo é público. `ranking_public_profiles` expõe apenas identidade, apelido, caminho de foto e data.
E-mails e solicitações são visíveis apenas ao administrador; dados de autorização nunca vêm de user_metadata.

O bucket público `ranking-avatars` aceita somente JPEG, PNG e WebP até 2 MiB.
Apenas contas aprovadas enviam fotos em sua própria pasta. Não há permissão de sobrescrita.
O cliente deve redimensionar fotos e usar nomes UUID, remover a foto anterior após salvar a substituição,
e explicar que a imagem aprovada é pública. O servidor valida propriedade do arquivo ao salvar o perfil.

As funções públicas são wrappers SECURITY INVOKER. A implementação SECURITY DEFINER fica no schema privado, com permissões explícitas e verificações de autorização no servidor.
RLS sem políticas nas tabelas privadas é intencional: bloqueio total de acesso direto.

## Configuração do Google

- Projeto Google `western-evening-516400-j1` (Kamusari Jogadores).
- OAuth Web, público externo, **Em produção**; apenas identidade Google, e-mail e perfil básico.
- Origem: `https://kamusaristore.github.io`.
- Callback: `https://innrdxfmkouavlujbgrf.supabase.co/auth/v1/callback`.
- Client Secret configurado pelo proprietário exclusivamente no Supabase.
- Site URL e único redirect autorizado: `https://kamusaristore.github.io/kamusari-ranking/`.
- Nenhum wildcard nem localhost autorizado.
- Login Google real e retorno ao site verificados em 30/11/2026.
- E-mails e solicitações ficam privados; somente apelido e foto de vínculos aprovados aparecem publicamente.

## Administração e novos jogadores

O administrador entra em **Minha conta → Cadastros da liga** para aprovar, recusar ou remover vínculos. Uma remoção não altera resultados esportivos. A concessão do papel administrador exige alteração no backend, sempre de uma conta Google verificada e identificada pelo proprietário.

O catálogo inicial está em `player-catalog.json`. Novos participantes da planilha aparecem automaticamente no ranking, mas a inclusão de novas identidades no catálogo de cadastro é feita pelo mantenedor. Use `CareerData.identity(nome).key` como chave, confira aliases com o organizador e faça upsert em `public.ranking_players`. Não deduza que nomes parecidos são a mesma pessoa, nem permita que o navegador grave no catálogo. Preserve as chaves existentes para manter os vínculos.

Os perfis não devem ser substituídos por dados locais ou simulados quando a API falhar. O ranking continua disponível mesmo se o serviço de contas estiver indisponível.

## Projeto antigo

`Raking` (`akfvxuszjevbuwypwwre`) foi inspecionado: sem tabelas de aplicação, usuários, arquivos ou Edge Functions. Foi devolvido ao estado pausado após a inspeção; não foi apagado. Ele não é utilizado por este cadastro.

## Validação local

15 testes Node aprovados (ranking, carreira e isolamento da projeção pública de perfis).
Cliente Supabase vendorizado na versão 2.120.0 com integridade npm registrada em vendor/manifest.json.
As verificações SQL completas passaram novamente após mover implementações privilegiadas para o schema privado.
# Facções · 01/12/2026

A migração `player_factions` adiciona `pirate`/`marine` ao perfil privado. `ranking_save_profile_details` salva a escolha com apelido e foto na mesma transação, usando as verificações de vínculo e propriedade já existentes. `ranking_public_profiles_v2` publica somente perfis vinculados; a API anterior continua disponível para páginas em cache. A facção é visual e não concede permissões nem altera resultados. Os testes transacionais incluem seleção válida, valor inválido/nulo, bloqueio de visitantes e contas pendentes, preservação por clientes antigos e retirada do perfil público ao revogar o vínculo.



## Bandos · 01/12/2026

`ranking_private.crews` e `crew_slots` têm RLS sem acesso direto. RPCs públicas SECURITY INVOKER chamam implementações privadas com search_path vazio. `ranking_public_crews` expõe apenas nome, imagem, criador e integrantes aceitos. `ranking_my_crew` exige Google verificado e retorna somente o bando e convites da identidade vinculada. `ranking_crew_action` verifica o autor em cada operação, sem confiar em IDs de usuário enviados pelo cliente.

As três vagas numeradas e únicas incluem convites; índice parcial impede duas participações aceitas para a mesma identidade. Alterações de bando usam uma trava transacional curta, além das constraints, para serializar aceites, criações e cancelamentos. Aceitar ou criar elimina os outros convites da pessoa. Revogar o vínculo remove sua participação; revogar o criador encerra o bando e os convites, por chaves estrangeiras, sem alterar recompensas.

O bucket público `ranking-crews` aceita JPEG/PNG/WebP até 2 MiB. Uploads exigem vínculo aprovado e pasta do auth.uid(); salvamento exige arquivo existente e pertencente ao criador. Não é permitido sobrescrever. Imagens são públicas e o aviso aparece antes do upload. Novas imagens usam UUID; arquivos antigos não são removidos automaticamente para não arriscar apagar uma imagem após resposta de rede ambígua.

Testes SQL usam dados sintéticos em transação revertida, cobrindo visitantes/pendentes, propriedade da imagem, capacidade, consentimento, convites de terceiros, múltiplos bandos, alteração por não criador, saída, encerramento e revogação. A auditoria mantém apenas os avisos prévios: RLS sem políticas no schema privado é intencional; proteção de senhas não se aplica ao login apenas Google.
