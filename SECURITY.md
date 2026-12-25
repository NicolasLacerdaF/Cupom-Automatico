# Segurança e privacidade

## Limite da instalação local

Use uma conta de Windows confiável e uma pasta privada com permissão de gravação. O processo escuta em `127.0.0.1`, verifica o endereço do servidor e restringe origens do navegador. **Outro programa local com acesso à porta pode operar o painel**, inclusive ler o QR durante o pareamento e alterar preferências. O cabeçalho `X-Cupom` verifica a versão. Não exponha a porta por túnel, proxy, encaminhamento ou hospedagem compartilhada.

O iniciador do Windows usa a porta 3334. A versão de desenvolvimento usa a porta 3333 por padrão. O identificador de instância de `/api/health` ajuda o iniciador a reconhecer o processo correto. Ele é legível por programas locais.

## Dados a proteger

Na instalação Windows, `data/` corresponde a `%LOCALAPPDATA%\CupomAutomatico\data`. No ZIP, é uma subpasta do projeto. Atualizar ou desinstalar o aplicativo mantém os dados pessoais no computador.

| Informação | Onde fica | Como tratar |
| --- | --- | --- |
| ID Amazon, vitrine, preferências e modelo de mensagem | `data/config.json` e possível cópia de migração `data/config-v1.json` | Identificadores e texto podem identificar a pessoa ou a marca. Exclua de relatórios e entregas. |
| Links importados | `data/links.json` | Reveja os vínculos antes de trocar a conta. Remova os antigos em **Histórico**. |
| Chaves e tokens de integração | `data/credentials.dpapi` ou variáveis do processo | O cofre usa DPAPI no contexto do usuário Windows. Um processo sob esse usuário pode ter acesso. Na execução direta pelo Node.js, valores de ambiente prevalecem e precisam de remoção separada. |
| Sessão do WhatsApp | `data/auth-sqlite` e possíveis arquivos de sessão legada ou arquivada em `data/` | Trate toda a pasta como credencial. O cofre de APIs não protege essa pasta. Para revogar o acesso, remova o aparelho pelo celular. |
| Atividade do painel | Até 40 itens em memória, com produto e possível indicação | Use **Limpar atividade** ou encerre o processo. Isso preserva as indicações salvas e os logs de versões antigas. |
| Pedidos e QR | Processados durante a conexão | Nunca compartilhe QR, mensagens, números, estado completo da API ou capturas sem revisar. |

O app consulta serviços das lojas em algumas conversões e se comunica com o WhatsApp quando conectado. Abrir o portal da loja usa o perfil de navegador escolhido. No modo em lote, o usuário autoriza a leitura opcional da área de transferência. Evite copiar informações sensíveis durante a importação.

## Entrega e suporte

- Guarde o instalador e o respectivo SHA-256 conforme o [guia de distribuição](docs/DISTRIBUICAO.md). O uso é reservado ao titular conforme a [licença](LICENSE.txt). A versão 3.0.1 não possui assinatura digital. Compare o hash com uma referência confiável e interrompa a instalação se houver divergência. A pasta de trabalho pode conter dados reais, mesmo quando `git status` aparece limpo.
- A licença não autentica o usuário. Preserve as credenciais de acesso ao Windows e limite o acesso ao computador. Mantenha propostas, contratos com dados de terceiros e documentos de identificação fora do Git e dos anexos públicos.
- Antes do envio ao Git, confira `git diff --cached` e rode `node scripts/verificar-repo.js`. O script verifica nomes, tipos, alguns padrões de segredo e referências. Complete a revisão manualmente.
- Para reproduzir um problema, use produtos fictícios e descreva versão, etapa, resultado esperado e erro sem credenciais. Relate vulnerabilidades diretamente ao responsável pelo repositório em canal privado. Não anexe a instalação do cliente.
- Em caso de vazamento, pause o bot, desconecte o dispositivo pelo celular e revogue ou renove os acessos afetados nos respectivos provedores. Verifique cópias e histórico de distribuição, restrinja acessos e avalie o impacto e as comunicações necessárias. Apagar só o arquivo atual deixa cópias anteriores intactas.

## Encerramento de uso

Desvincule o aparelho no WhatsApp, revogue acessos de API desnecessários e encerre o servidor. Se o usuário solicitar remoção, confira a pasta exata de instalação e os backups existentes com ele antes de excluir arquivos. Preserve apenas os dados cuja retenção tenha sido definida e autorizada.
