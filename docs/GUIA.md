# Guia de uso do Cupom Automático 3.0.1

**Uso exclusivo de Nicolas Lacerda.** Este guia se destina ao titular e a quem ele vier a autorizar por contrato individual escrito. A [licença proprietária](../LICENSE.txt) acompanha o aplicativo. Para consultá-la offline, abra **Licença de uso** no rodapé do painel ou o arquivo `app\LICENSE.txt` na pasta de instalação.

Use o PC para transformar o endereço de um produto em uma indicação de afiliado. O WhatsApp é opcional. A loja confirma as comissões de compras elegíveis no painel de afiliados. Gerar um link não garante comissão nem desconto.

## Primeira instalação no Windows

O instalador para **Windows 10 ou 11 de 64 bits (x64)** inclui o Node.js e as dependências do aplicativo. O Windows precisa ter o .NET Framework 4.8 ou superior. A instalação vale para o usuário atual e dispensa permissões de administrador.

1. Execute **Cupom-Automatico-3.0.1-win-x64.exe**. Leia a licença e prossiga apenas se a declaração de autorização se aplicar a você. A caixa de seleção não concede uma licença.
2. Abra **Cupom Automático** pelo menu Iniciar ou pelo atalho da Área de Trabalho.
3. O painel abre no navegador em [http://127.0.0.1:3334/](http://127.0.0.1:3334/). Para reabri-lo, use o ícone do aplicativo na bandeja do Windows, perto do relógio. Se ele estiver oculto, clique na seta para ver os outros ícones.

**Se você usava a versão 2.x**, desligue o bot, desconecte o WhatsApp e encerre o servidor antigo antes de abrir a nova versão. O instalador não importa os dados anteriores. Cadastre as contas novamente, confira os links no PC e vincule o WhatsApp apenas se desejar. Mantenha somente um bot ativo por conta.

**Teste sem conta.** No [modo sem API](http://127.0.0.1:3334/#sem-api), cole `https://shopee.com.br/product/123/456` e clique em **Preparar links**. Confira se o painel identifica a Shopee e oferece **Copiar e abrir Shopee**. Pare nessa etapa. O endereço é fictício e serve apenas para testar a identificação.

Se você recebeu o código em um ZIP, siga as [instruções para o ZIP](#uso-opcional-pelo-zip). Os atalhos deste guia abrem o aplicativo instalado na porta 3334.

## Configure as lojas que você usa

Em [Contas](http://127.0.0.1:3334/#contas), preencha os identificadores da Amazon ou do Magalu e clique em **Salvar identificadores**. Para as APIs, use **Acesso às APIs → Salvar acesso** na seção da loja correspondente.

| Loja | O que informar |
| --- | --- |
| Amazon Brasil | Seu [ID de rastreamento](https://associados.amazon.com.br/home/account/tag/manage) terminado em `-20`. O app confere o formato localmente. Confirme a titularidade do ID no painel de Associados. |
| Magalu | O nome exato da vitrine no [painel Magalu](https://www.magazinevoce.com.br/admin), sem o endereço completo. Clique em **Verificar**. Para emitir o OneLink, a API precisa reconhecer a loja, o produto e o promotor. |
| Shopee | Com a [Open API de afiliados](https://affiliate.shopee.com.br/open_api) aprovada, informe o App ID e o Secret. Se o acesso estiver indisponível, use o [modo sem API](#shopee-e-mercado-livre-sem-api). |
| Mercado Livre | Use o modo sem API e compartilhe pelo PC. Mesmo as indicações salvas exigem envio manual. |
| TikTok Shop | Para a [integração de criadores](https://partner.tiktokshop.com/docv2/page/generate-general-sharing-links-202505), informe App Key, App Secret e token de criador com permissão `creator.affiliate.share_link.read`. A conta de vendedor sozinha é insuficiente. Sem autorização, use a função de compartilhar do programa de criadores. |

## Gere um link no PC

1. Em [Gerador → Um link](http://127.0.0.1:3334/#gerador), cole a URL completa do produto. Para informar apenas o ASIN de dez caracteres ou o SKU, selecione Amazon ou Magalu, respectivamente.
2. Clique em **Gerar link de afiliado**. Confira o produto e a conta antes de divulgar.
3. Use **Copiar link** ou **Copiar mensagem**. A mensagem inclui o aviso de comissão. Nenhuma das opções envia a indicação.

Com o ID fictício `exemplo-20`, a entrada `https://www.amazon.com.br/dp/B012345678` produz `https://www.amazon.com.br/dp/B012345678?tag=exemplo-20`. Use seu próprio ID e um produto real ao divulgar.

## Shopee e Mercado Livre sem API

Abra o [modo sem API](http://127.0.0.1:3334/#sem-api) no perfil do navegador em que você entrou na conta de afiliado. A primeira emissão acontece no portal oficial, sob seu controle.

1. Cole até cinco endereços de produtos diferentes da mesma loja, um por linha. Clique em **Preparar links**.
2. O app separa os produtos já salvos. Clique em **Copiar e abrir** para levar apenas os que faltam ao portal.
3. Na nova aba, cole com `Ctrl+V`. Confira a conta e a etiqueta da campanha, se houver. Gere e copie os links curtos na ordem dos produtos.
4. Volte ao app e importe ou cole os resultados. Se ativou a leitura única antes de abrir a loja, ela vale por três minutos.
5. Confira cada par de produto e indicação, marque a confirmação e salve. Se a loja recusar um item, retire-o e prepare o lote novamente para manter a ordem.

**O link curto oculta o destino e a conta.** O app valida o domínio. Uma associação errada pode encaminhar alguém para outro produto. As indicações salvas têm prioridade sobre a API. Ao trocar de conta, remova as antigas em **Histórico → Indicações salvas → Remover**.

O bot pode reutilizar indicações salvas da Shopee em novos pedidos. Pedidos anteriores ficam sem reenvio automático.

## WhatsApp opcional

O Baileys usa uma conexão não oficial com o WhatsApp Web. Há risco de restrição ou bloqueio da conta. Ative as respostas somente onde as pessoas solicitaram indicações.

1. Teste a indicação no PC. Em [WhatsApp](http://127.0.0.1:3334/#whatsapp), clique em **Vincular aparelho**.
2. No celular, entre em **WhatsApp → Aparelhos conectados → Conectar aparelho** e leia o QR.
3. Para começar, escolha **Somente com /link antes do endereço**. A outra opção permite responder a links recebidos em conversas privadas sem comando. Os grupos começam desativados e sempre exigem `/link` quando habilitados.
4. Mantenha `{link}` na mensagem. Use `{loja}` para incluir o nome da loja. Clique em **Salvar preferências**, depois em **Ligar bot** e confirme.

Peça a outra pessoa que envie um produto por mensagem, seguindo este modelo fictício.

```text
/link https://www.amazon.com.br/dp/B012345678
```

O bot ignora mensagens próprias e antigas. Por padrão, espera dois segundos, respeita um intervalo de 30 segundos por conversa e limita as respostas a 40 por hora. Consulte o [Histórico](http://127.0.0.1:3334/#historico) se um pedido ficar sem resposta.

## Como pausar e encerrar

| Controle | Efeito |
| --- | --- |
| **Desligar bot** | Pausa as respostas. A conexão e o gerador do PC continuam disponíveis. |
| **Desconectar** | Interrompe a conexão automática e preserva a sessão. Para revogar o acesso, desconecte o aparelho pelo celular. |
| **Desligar app** | Interrompe as conversões e desconecta o WhatsApp. O painel permanece aberto. **Ligar aplicativo** restaura o gerador com o bot desligado. |
| **Encerrar servidor** | Encerra o processo pelo rodapé. Você também pode sair pelo menu do ícone na bandeja. Para voltar, abra **Cupom Automático** pelo menu Iniciar. |

**Fechar a aba do navegador mantém o aplicativo em execução.** Se o bot estiver ligado, ele poderá continuar respondendo. Para evitar reconexão na próxima abertura, use **Desconectar** antes de sair.

## Privacidade e manutenção

Mantenha a porta do painel restrita ao computador. Nunca compartilhe o QR, a pasta `data`, os logs ou uma cópia da sua instalação.

- **Histórico** mantém até 40 registros na memória, sem nomes ou números de contatos. **Limpar atividade** ou encerrar o servidor apaga essa lista.
- O aplicativo instalado guarda as preferências, os identificadores, as indicações salvas e a sessão vinculada em `%LOCALAPPDATA%\CupomAutomatico\data`. O Windows protege as credenciais das APIs com o usuário que as salvou.
- **Para atualizar**, encerre o aplicativo e execute o novo instalador no mesmo perfil do Windows. Para remover o programa, procure **Cupom Automático** em **Configurações → Aplicativos** e escolha **Desinstalar**.
- **Atualizações e desinstalações preservam os dados locais.** Uma reinstalação no mesmo perfil pode recuperar os acessos anteriores. Antes de deixar de usar o PC, desvincule o aparelho pelo celular e revogue os acessos das lojas que não serão mais usados.

Para excluir o perfil após a desinstalação, encerre o processo, desvincule o aparelho e revogue as credenciais que não usará mais. Confira se há vínculos manuais a preservar antes de remover a pasta de dados correspondente à instalação. Essa remoção apaga as preferências, os vínculos e as sessões locais. Revise também as cópias de segurança.

## Solução de problemas

| Problema | Como resolver |
| --- | --- |
| A instalação falhou | Confira a versão e a arquitetura do Windows e o .NET Framework. Encerre o aplicativo pela bandeja antes de executar o instalador de novo. |
| O painel não abriu | Inicie o aplicativo pelo menu Iniciar e use o ícone na bandeja. Se a porta 3334 estiver ocupada, identifique o outro programa antes de tentar novamente. |
| O painel parece desatualizado | Recarregue com `Ctrl+F5`. Confira se está usando a porta 3334 para o instalador ou 3333 para o ZIP. |
| O app recusou um link curto ou com indicação | Abra o produto na loja e copie o endereço completo da página original. Evite URLs de vídeo ou do painel de afiliados. |
| O Magalu não encontrou a vitrine | Confira a grafia no painel oficial e tente **Verificar** mais tarde. A API pode demorar a reconhecer uma nova vitrine. |
| O token do TikTok expirou | Renove o token de criador e atualize o acesso em **Contas**. |

## Uso opcional pelo ZIP

Estas etapas são exclusivas da versão em código-fonte. Quem usou o instalador já tem tudo de que precisa para iniciar o aplicativo.

1. Instale o [Node.js](https://nodejs.org/) 24 com npm e extraia a pasta inteira do ZIP em um local privado onde você possa gravar arquivos.
2. Abra **Iniciar.bat**. A primeira execução usa a internet para instalar as dependências. Mantenha a janela do terminal aberta.
3. Acesse o [painel do ZIP](http://127.0.0.1:3333/). Use os menus desse painel para navegar. Os dados ficam na subpasta **data** da pasta extraída.
4. Para reparar as dependências, encerre o servidor e execute `npm.cmd ci --ignore-scripts` no PowerShell na pasta que contém `package.json`. Depois abra **Iniciar.bat** novamente.
