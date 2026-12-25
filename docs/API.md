# API local do Cupom Automático

A API integra um programa no mesmo computador ao gerador. O uso é reservado a Nicolas Lacerda, salvo contrato individual escrito. A conversão pelo PC funciona com o WhatsApp desconectado. Nenhuma rota HTTP envia uma mensagem diretamente.

O painel disponibiliza a [licença integral](../LICENSE.txt) por `GET /licenca.txt` em texto simples UTF-8. Essa página de consulta fica fora das rotas `/api` e não consulta credenciais nem o perfil do operador.

**Endereço da instalação Windows** · `http://127.0.0.1:3334`. O iniciador define a porta automaticamente. No ZIP e no repositório, use `http://127.0.0.1:3333` por padrão ou altere `PORTA` para um inteiro de 1 a 65535.

O servidor escuta apenas em `127.0.0.1`. Aceita `Host` igual a `127.0.0.1` ou `localhost` com a porta em uso. Se a chamada à API incluir `Origin`, ele deve coincidir com a origem HTTP do pedido. O servidor recusa `Sec-Fetch-Site` igual a `cross-site` ou `same-site`.

**Limite de confiança** · Qualquer processo local com acesso à porta pode operar o aplicativo. O cabeçalho `X-Cupom` verifica a versão do cliente e não autentica o usuário. Mantenha a API fora da internet e de túneis. O estado pode conter um QR de pareamento, identificadores de afiliado e links privados.

Todos os pedidos `POST` exigem `Content-Type: application/json` e um objeto JSON de até 32 KiB. Envie `{}` para ações sem parâmetros.

## Primeira consulta no PowerShell

Com o aplicativo em execução, consulte o processo e exiba somente os campos necessários do painel.

```powershell
$base = 'http://127.0.0.1:3334'
Invoke-RestMethod -Uri "$base/api/health"
$estado = Invoke-RestMethod -Uri "$base/api/state" -Headers @{ 'X-Cupom' = '2' }
$estado.powered
if ($estado.powered) {
    $estado.state.status
    $estado.config.enabled
}
```

| Método e rota | Retorno |
| --- | --- |
| `GET /api/health` | `{"app":"cupom-automatico","version":2}` identifica o processo e a versão do protocolo, mesmo com o gerador desligado. O iniciador da versão 3 também recebe `instance`, identificador temporário do processo, sem função de autenticação. |
| `GET /api/state` | Requer `X-Cupom: 2`. Devolve o estado do painel. |

Nas tabelas abaixo, **estado** significa a mesma resposta de `GET /api/state`. Quando ligado, o aplicativo devolve `ok` e `powered` iguais a `true`, além dos campos abaixo.

| Campo | Conteúdo |
| --- | --- |
| `config` | Preferências atuais, incluindo as opções do bot e os identificadores públicos das lojas. |
| `state` | Conexão do WhatsApp com `status`, `detail`, `number` mascarado e `qr` como URL de dados durante o pareamento. |
| `events` | Até 40 eventos em memória, do mais recente ao mais antigo. Cada evento traz `at` em milissegundos desde a época Unix, `channel` e `type`. Pode incluir loja, produto, detalhe, origem e URL. |
| `saved` | Vínculos manuais com `store`, `id`, `product`, `key` e `url`. |
| `access` | `shopee` e `tiktok` indicam se os campos locais atendem ao formato exigido. A plataforma ainda pode recusar o acesso. |
| `warning` | Aviso de leitura do cofre ou texto vazio. |

Quando desligado, o estado se reduz a `{"ok":true,"powered":false}`.

## Converter um produto

`POST /api/convert` aceita `url` ou `text`. Se ambos forem enviados, `url` tem prioridade quando diferente de `null`. O campo `mode` aceita `auto` por padrão ou uma loja específica entre `amazon`, `magalu`, `shopee`, `ml` e `tiktok`. Com a loja selecionada, também é possível enviar apenas um ASIN Amazon de 10 caracteres ou um SKU Magalu de 4 a 24 caracteres, ambos alfanuméricos.

O exemplo usa um ASIN fictício e pressupõe que a tag da Amazon já foi configurada no painel. Ele não altera as preferências.

```powershell
$corpo = @{ url = 'https://www.amazon.com.br/dp/B012345678' } | ConvertTo-Json
$resultado = Invoke-RestMethod -Method Post -Uri "$base/api/convert" -ContentType 'application/json' -Body $corpo
$resultado | Select-Object store, product, url, source, message
```

Com a tag fictícia `ficticio-20`, o resultado esperado é o seguinte.

```json
{
  "ok": true,
  "store": "amazon",
  "product": "https://www.amazon.com.br/dp/B012345678",
  "url": "https://www.amazon.com.br/dp/B012345678?tag=ficticio-20",
  "source": "tag",
  "message": "Aqui está o produto na Amazon!\nhttps://www.amazon.com.br/dp/B012345678?tag=ficticio-20\n\n#publi · Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas."
}
```

`product` identifica o produto normalizado. `url` contém a indicação. `source` identifica a origem da indicação como `tag`, `api` ou `saved`. Para compartilhar, prefira `message`, que inclui o aviso de comissão. O sucesso da operação não confirma elegibilidade de compra ou pagamento.

- Cada pedido gera no máximo um resultado. A busca considera até 8 URLs reconhecidas nos primeiros 16.000 caracteres, com até 4.096 caracteres por URL. Ao encontrar um produto válido no modo escolhido, a conversão termina com o resultado desse produto, mesmo se faltar configuração.
- Links com sinais conhecidos de atribuição são ignorados. Prefira a URL completa. A expansão admite um encurtador por pedido, até 3 consultas `HEAD` em 6 segundos, sempre dentro da mesma plataforma. O Mercado Livre exige endereço direto.
- O gerador admite até 8 conversões simultâneas entre PC e WhatsApp. Uma alteração de configuração, credenciais ou vínculos durante uma conversão pode invalidar o resultado.

## Vínculos e lotes

Use a indicação gerada pela própria conta e confira o destino antes de confirmar. A validação local reconhece formatos da plataforma. Um código curto por si só não comprova qual é o produto ou quem recebe a comissão.

| Rota POST | Corpo | Retorno e efeito |
| --- | --- | --- |
| `/api/links` | `{"product":"…","url":"…","confirmed":true}` | Estado. Cria ou substitui o vínculo de um produto Magalu, Shopee, Mercado Livre ou TikTok Shop. A indicação deve usar HTTPS e pertencer à mesma loja. |
| `/api/links/remove` | `{"key":"shopee:123/456"}` | Estado. Use a chave obtida em `saved`. |
| `/api/batch/prepare` | `{"text":"…"}` | `ok`, `store` e `items` na ordem recebida. Cada item tem os campos de um vínculo. `url` vem vazia se faltar indicação. Sem gravação ou chamada à loja. |
| `/api/batch/save` | `{"confirmed":true,"rows":[{"product":"…","url":"…"}]}` | Estado. Revalida todas as linhas antes de gravar. Recusa trocar um vínculo existente ou reutilizar um código curto para outro produto. |

A lista comporta 500 produtos. Cada lote aceita de 1 a 5 produtos distintos de uma única plataforma, Shopee ou Mercado Livre. Use um endereço completo por linha, sem encurtadores ou indicação prévia. Linhas em branco são ignoradas.

```powershell
$produtos = @(
    'https://shopee.com.br/product/123/456'
    'https://shopee.com.br/product/123/789'
)
$corpo = @{ text = $produtos -join [Environment]::NewLine } | ConvertTo-Json
$lote = Invoke-RestMethod -Method Post -Uri "$base/api/batch/prepare" -ContentType 'application/json' -Body $corpo
$lote.items | Select-Object key, product, url
```

## Contas e preferências

| Rota POST | Corpo | Retorno e efeito |
| --- | --- | --- |
| `/api/config` | Objeto com os campos a alterar | Estado. Valida as opções antes de gravar. |
| `/api/validate-magalu` | `{"store":"vitrineexemplo"}` | Consulta a loja e devolve `ok`, `store` e `detail`. Para salvar, atualize `magaluStore` em `/api/config`. |
| `/api/credentials` | `store` e os campos da plataforma ou `{"store":"shopee","remove":true}` | Estado. Grava ou remove os dados da plataforma no cofre do Windows. |

| Campo de `/api/config` | Padrão | Validação ou efeito |
| --- | --- | --- |
| `amazonTag` | vazio | Tag brasileira terminada em `-20` ou vazio para limpar. |
| `magaluStore` | vazio | Nome da vitrine com até 100 letras sem acentos, dígitos, `_` ou `-`. Aceita vazio e normaliza para minúsculas. |
| `enabled` | `false` | Ativa as respostas automáticas somente com WhatsApp conectado. |
| `autoConnect` | `false` | Tenta reconectar na inicialização se houver pareamento. |
| `groupsEnabled` | `false` | Permite grupos. O comando `/link` seguido de espaço e URL continua obrigatório. |
| `requireCommand` | `false` | Exige também o comando nas conversas individuais. |
| `delaySeconds` | 2 | Inteiro de 0 a 15 para o atraso antes do envio. |
| `cooldownSeconds` | 30 | Inteiro de 0 a 600 para o intervalo por conversa após envio bem-sucedido. |
| `maxPerHour` | 40 | Inteiro de 1 a 200 para o limite global de respostas em uma hora. |
| `messageTemplate` | `Aqui está o produto na {loja}!` e `{link}` na linha seguinte | Até 500 caracteres, `{link}` obrigatório, `{loja}` opcional, sem URLs HTTP ou HTTPS fixas. O aviso de comissão é acrescentado pelo servidor. |

Para credenciais, prefira o formulário do painel. Evite deixar valores reais no histórico do terminal. Os campos são strings de até 8.192 caracteres enviados no mesmo nível de `store`.

- `shopee` requer `SHOPEE_APP_ID` com 1 a 32 dígitos e `SHOPEE_SECRET`.
- `tiktok` requer `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET` e `TIKTOK_ACCESS_TOKEN`. `TIKTOK_CAMPAIGN_ID` é opcional e deve ser um inteiro positivo em texto de até 20 dígitos. Omiti-lo na atualização remove a campanha do cofre.

O iniciador do Windows não repassa variáveis das lojas. Ao iniciar diretamente pelo Node.js, variáveis de ambiente não vazias com esses nomes têm prioridade por campo. Remover uma chave do cofre não apaga variáveis do processo.

## Controles independentes

| Rota POST | Corpo | Efeito |
| --- | --- | --- |
| `/api/whatsapp/start` | `{}` | Solicita conexão, grava `autoConnect: true` e retorna o estado. Acompanhe `state.status` até `conectado` ou `qr`. Conectar não ativa automaticamente as respostas. |
| `/api/config` | `{"enabled":false}` | Pausa as respostas e mantém a conexão e o PC disponíveis. Retorna o estado. |
| `/api/whatsapp/stop` | `{}` | Fecha a conexão, desativa respostas e reconexão automática e preserva o pareamento válido. Retorna o estado. |
| `/api/power` | `{"enabled":false}` ou `{"enabled":true}` | Desliga ou liga o gerador. Ao desligar, interrompe consultas e WhatsApp, desativa respostas e reconexão. O servidor continua disponível. Retorna o estado. |
| `/api/clear-log` | `{}` | Apaga somente o histórico em memória e retorna o estado. |
| `/api/shutdown` | `{}` | Responde `{"ok":true}` e agenda o encerramento do processo. Preserva as preferências. Para reiniciar, abra **Cupom Automático** pelo menu Iniciar. No ZIP ou no repositório, use `Iniciar.bat` ou `npm start`. |

O botão geral e o controle de respostas usam o mesmo nome de campo, `enabled`, em rotas diferentes. Ao desligar o gerador, só `/api/power` e `/api/shutdown` continuam aceitando POST. Para encerrar sem reconexão no próximo início, pare o WhatsApp antes de encerrar.

## Tratamento de falhas

Em caso de erro, leia `ok: false` e `detail`. O cliente deve tomar decisões pelo status HTTP e por `code` quando presente. O PowerShell lança uma exceção para respostas HTTP de erro.

| HTTP | Motivo ou ação |
| --- | --- |
| 400 | JSON inválido ou grande demais, campo inválido, cabeçalho de versão ausente ou incorreto, erro de validação da loja ou mudança de configuração durante a conversão. |
| 403 | Host ou origem recusados. |
| 404 | Rota da API inexistente. |
| 415 | POST sem o tipo de conteúdo JSON esperado. |
| 422 | O gerador não conseguiu produzir uma indicação. Consulte `code`. |
| 500 | Falha local. Verifique a pasta de dados e as permissões. |
| 503 | Aplicativo desligado, em transição ou pedido de um ciclo anterior. Consulte o estado antes de repetir. |

Em `422`, corrija a entrada para `invalid`, `mismatch`, `attributed`, `short` ou `product`. Para `setup`, configure a conta. Para `manual`, gere e confirme a indicação na plataforma. Para `busy`, aguarde. Para `provider`, verifique a autorização e a disponibilidade da integração. A resposta pode incluir `store` e `product`. Em falhas do Magalu, `storefront` é uma sugestão de vitrine e jamais deve ser usada como indicação do produto.

Consulte também a [arquitetura](ARQUITETURA.md) e os [testes do contrato HTTP](../test/api.test.js).
