# Arquitetura do Cupom Automático

O servidor usa Node.js 24.24.0 incluído no instalador Windows x64. A execução pelo código-fonte exige Node.js 24 ou superior. Um painel web e um bot opcional compartilham a mesma configuração, o mesmo gerador e uma lista local de indicações. A unidade de uso é **um perfil de afiliado por pasta de dados**. O programa não registra vendas nem calcula comissões.

[Guia de uso](GUIA.md) · [Contrato da API local](API.md)

## Inicialização no Windows

O [instalador NSIS](../installer/setup.nsi) cria atalhos por usuário para `CupomAutomatico.exe`. O [iniciador em C#](../installer/Launcher.cs) usa o .NET Framework 4.8, mantém um ícone na bandeja e executa `app\runtime\node.exe` sem janela de console. Ele passa a porta 3334 e um identificador temporário em `CUPOM_INSTANCE`. Confere esse identificador em `GET /api/health` antes de abrir o navegador ou solicitar o encerramento do servidor. Um novo clique no atalho pede à instância ativa que reabra o painel.

O ZIP e a execução via npm usam a porta 3333 por padrão e os binários do ambiente de desenvolvimento. A versão do protocolo HTTP permanece em 2.

### Como a licença acompanha cada cópia

O arquivo [LICENSE.txt](../LICENSE.txt) é a fonte do texto exibido no painel e entregue nos pacotes. O servidor expõe apenas esse arquivo adicional por `/licenca.txt`. O empacotador o inclui no ZIP e o instalador o copia para `app\LICENSE.txt`. O assistente interativo usa uma cópia em UTF-16 para exibir a mesma redação com acentos. Os testes comparam as cópias instaladas e a resposta local com a origem.

O aviso de uso exclusivo e a caixa de confirmação não implementam ativação, autenticação ou concessão de licença. O fluxo silencioso de testes não exibe o assistente. O [escopo dos direitos](DIREITOS.md) e o [modelo de segurança](../SECURITY.md) são independentes.

## Do pedido à indicação

```mermaid
flowchart TD
    PC["Painel no PC"] --> HTTP["API local"]
    WA["Nova mensagem no WhatsApp"] --> Bot["Bot verifica regras e reserva vaga"]
    HTTP -->|Converter| Link["Identificar loja e produto"]
    Bot --> Link
    Link -->|Amazon| Tag["Montar URL com a tag"]
    Link -->|Outras lojas| Busca{"Vínculo válido e permitido no canal?"}
    Busca -->|Sim| Salvo["Reutilizar indicação"]
    Busca -->|Não| Adaptador{"Integração configurada?"}
    Adaptador -->|Sim| API["Consultar a plataforma e validar a resposta"]
    Adaptador -->|Não| Pendente["Sinalizar pendência no painel"]
    API -->|Falha| Erro["Registrar erro sem enviar link"]
    API -->|Sucesso| Msg["Preparar mensagem com aviso de comissão"]
    Salvo --> Msg
    Tag --> Msg
    Msg -->|Origem PC| Resultado["Devolver ao solicitante"]
    Msg -->|Origem WhatsApp| Envio["Revalidar sessão e regras antes de enviar"]
```

Uma conversão devolve um produto por vez. A ausência de uma indicação válida nunca autoriza enviar a URL comum como se fosse comissionada. No Mercado Livre, a divulgação é sempre manual, mesmo quando já existe um vínculo salvo.

## Organização do código

| Caminho | Responsabilidade |
| --- | --- |
| [Iniciar.bat](../Iniciar.bat) e [server.js](../server.js) | Inicialização pelo ZIP, servidor Express local, arquivos estáticos de `public/`, rotas, estado em memória e ciclo de desligamento. |
| [public/app.js](../public/app.js) e [public/navegador.js](../public/navegador.js) | Interface do painel, configurações, conversão individual e fluxo assistido de lotes. |
| [link.js](../link.js) | Extração de URLs, domínios aceitos, reconhecimento do produto e atribuição prévia, escolha da integração, validação manual e mensagem final. |
| [magalu.js](../magalu.js), [shopee.js](../shopee.js) e [tiktok.js](../tiktok.js) | Requisições às plataformas, tratamento de erros e validação das indicações devolvidas. |
| [lotes.js](../lotes.js) | Prepara a lista em ordem, recalcula a identidade dos itens e valida todas as linhas antes da gravação. |
| [whatsapp.js](../whatsapp.js) e [bot.js](../bot.js) | Pareamento e conexão Baileys, recebimento de notificações, comandos, limites e envio. |
| [settings.js](../settings.js) e [vault.js](../vault.js) | Preferências, migração, vínculos e cofre das credenciais de API. |
| [test/](../test/) | Testes do servidor, das regras de negócio, das integrações e da persistência. |

### Identidade e prioridade de conversão

`link.js` cria uma chave `store:id` sem os parâmetros de rastreamento do remetente. Ela permite reconhecer formatos diferentes da URL do mesmo produto. IDs numéricos são mantidos como texto para evitar perda de precisão. Para entradas sem indicação prévia, a decisão segue a tabela.

| Plataforma | Chave ilustrativa | Estratégia |
| --- | --- | --- |
| Amazon Brasil | `amazon:B012345678` | Normaliza o ASIN em maiúsculas e monta a URL com `amazonTag`. Sem cadastro manual. |
| Magalu | `magalu:abcd1234` | Busca vínculo salvo pelo SKU em minúsculas. Caso contrário, resolve a vitrine e valida a indicação retornada para a loja, o promotor e o produto. |
| Shopee | `shopee:123/456` | Busca pelo par loja/produto. Sem vínculo, usa a Open API com credenciais configuradas ou solicita geração manual. |
| TikTok Shop | `tiktok:123456789` | Busca pelo ID do produto. Sem vínculo, usa a integração de criador com credenciais configuradas ou solicita indicação manual. |
| Mercado Livre | `ml:catalogo-12345` ou `ml:item-12345` | Distingue catálogo de anúncio. O PC recupera o vínculo salvo. O bot não o envia. O código atual não tem adaptador de API para esta loja. |

O tipo de resultado (`tag`, `api` ou `saved`) descreve como a indicação foi obtida. Uma resposta da API não cria automaticamente um cadastro em `links.json`. Se mudar de conta de afiliado, revise ou remova os vínculos antigos. **A chave identifica o produto e não inclui a conta**. Um vínculo salvo pode ter prioridade sobre as novas credenciais.

### Fluxo sem API da Shopee e do Mercado Livre

1. O painel envia de 1 a 5 URLs da mesma loja a `/api/batch/prepare`. A preparação consulta apenas os vínculos locais.
2. O usuário abre o gerador da loja com seu perfil do navegador, gera os links e os traz de volta na ordem dos produtos. O painel não extrai cookies, senhas ou dados da aba da loja.
3. A importação opcional lê a área de transferência uma vez. Se autorizada para o retorno ao painel, a leitura expira em três minutos. Também é possível colar os resultados.
4. O usuário confere os pares e confirma. `/api/batch/save` rejeita produtos repetidos, códigos curtos reutilizados e substituições de vínculos diferentes. Só depois de validar o conjunto grava a lista.

O servidor reconhece formatos de links curtos, mas não verifica a titularidade ou o destino de cada código opaco. Um cadastro manual fica disponível para próximos pedidos. O bot não reenvia mensagens pendentes depois do cadastro.

## Estados e concorrência

Há três controles independentes. Para consultar os valores por HTTP, use [a rota de estado](API.md#primeira-consulta-no-powershell).

| Estado | Interpretação |
| --- | --- |
| `powered` | O processo inicia com o gerador ligado. Desligar interrompe as consultas em andamento, desativa respostas e reconexão e fecha o WhatsApp. O servidor permanece acessível para religar ou encerrar. |
| `state.status` | A conexão passa por `desconectado`, `conectando`, `qr`, `conectado` ou `erro`. `autoConnect` só inicia uma reconexão na abertura se houver pareamento salvo. |
| `config.enabled` | Autoriza respostas automáticas. Pausar mantém a conexão disponível e permite continuar no PC. Ativar exige conexão estabelecida. |

**Consultas em andamento.** O servidor compartilha 8 vagas de conversão entre os dois canais. Cada ciclo ligado tem um `AbortController` próprio. As consultas externas combinam o sinal desse ciclo com o prazo do adaptador. Um pedido do ciclo desligado não pode continuar consultando a plataforma depois de religar. Alterar preferências, credenciais ou vínculos troca a referência da configuração e invalida resultados pendentes.

**Entrada do WhatsApp.** `whatsapp.js` aceita notificações novas desde a abertura da conexão e descarta histórico, mensagens próprias e eventos de uma conexão antiga. `bot.js` processa texto e legendas de imagens, vídeos e documentos. Filtra o tipo de conversa e o comando antes de reservar uma vaga. Em grupos habilitados, `/link` é obrigatório.

**Envio.** A deduplicação mantém até 3.000 pares de conversa e mensagem. Há uma conversão por conversa e até 5 simultâneas no bot. O limite de uma hora considera envios concluídos na janela e reservas ativas. O intervalo por conversa começa no envio bem-sucedido. Antes do envio, o bot confere novamente a sessão e a configuração após o atraso escolhido. A prévia automática do link é desativada. Uma mensagem já entregue ao transporte não pode ser cancelada por esses controles.

## Dados locais

O iniciador define `CUPOM_DATA_DIR` como `%LOCALAPPDATA%\CupomAutomatico\data`. No ZIP ou no repositório, `server.js` usa `data/` na raiz do projeto por padrão. A tabela abaixo usa `data/` para ambos os casos. **Exclua a pasta inteira de repositórios, pacotes de distribuição e chamados de suporte**, inclusive sessões antigas, temporários e cópias de segurança.

| Local | Conteúdo e ciclo de vida |
| --- | --- |
| `data/config.json` | Configuração em texto simples. Na migração, `config-v1.json` guarda a versão anterior. A migração reaproveita a tag compatível e os limites válidos com automação pausada. |
| `data/links.json` | Indicações manuais em texto simples. A leitura revalida os pares de produto e URL. |
| `data/credentials.dpapi` | Credenciais de API protegidas pelo DPAPI do usuário Windows. Ao executar diretamente pelo Node.js, as variáveis de ambiente têm prioridade por campo. O cofre não engloba os demais arquivos. |
| `data/auth-sqlite/session.db` e arquivos auxiliares | Pareamento e chaves de uma nova sessão do WhatsApp. Instalações antigas podem continuar usando `data/auth/`. Uma sessão revogada pode ser arquivada com sufixo `-revogado-…`. |
| Memória do processo | QR durante o pareamento, credenciais em uso, até 40 eventos, deduplicação e limites por conversa. O histórico do painel omite o texto original e o identificador da conversa, mas pode conter produtos e URLs. |

Configurações e vínculos são gravados primeiro em arquivo temporário e depois renomeados. Evite executar dois processos com a mesma pasta de dados. O estado de cada processo é carregado na abertura e não há coordenação de escritas entre instâncias.

O servidor local pressupõe um único operador de confiança. Para um piloto com terceiros, use instalações separadas e vazias. Antes de oferecer acesso remoto compartilhado, será preciso implementar autenticação, autorização por usuário e isolamento de contas, vínculos, sessões, histórico e limites. Alterar o endereço de escuta não resolve essas necessidades.

## Como evoluir uma integração

Para acrescentar, por exemplo, uma API autorizada de afiliados ao Mercado Livre, mantenha o fluxo manual disponível e confirme primeiro que a conta tem acesso ao serviço de geração de indicações. O exemplo a seguir descreve uma extensão futura.

1. Crie um módulo de plataforma que receba a identidade do produto, credenciais e a função `request` injetada. Use um destino de API conhecido, prazo explícito e validação da URL devolvida. Trate recusas e respostas inesperadas sem registrar segredos.
2. Integre o módulo em `convert`, em [link.js](../link.js), mantendo a distinção entre catálogo e anúncio, a prioridade do cadastro salvo e o bloqueio de envio automático do Mercado Livre. Para uma loja nova, registre também os domínios, caminhos de produto, sinais de indicação e formatos manuais permitidos.
3. Se precisar de chaves, atualize a lista em `server.js`, os campos permitidos em `vault.js` e o formulário em `public/`. Exponha apenas o indicador de configuração no estado. Não coloque tokens no cliente ou em `config.json`.
4. Cubra sucesso, acesso negado, ausência de credenciais, tempo esgotado, destino incorreto, atribuição prévia e desligamento durante a consulta. Atualize o guia e a documentação da API se o contrato mudar.

### Testes locais

Com as dependências instaladas, execute `npm test` na raiz. Para revisar apenas os fluxos de conversão e envio, use o comando abaixo.

```powershell
node --test test/link.test.js test/lotes.test.js test/bot.test.js test/api.test.js
```

[test/api.test.js](../test/api.test.js) usa `createApp` com diretório temporário, porta local efêmera, ambiente isolado e integrações simuladas. [test/whatsapp.test.js](../test/whatsapp.test.js) também cobre o ciclo do socket com transporte desativado. Os testes de DPAPI dependem do Windows. A suíte verifica o comportamento local e não comprova autorização real, elegibilidade de produtos ou atribuição de comissão nas plataformas.
