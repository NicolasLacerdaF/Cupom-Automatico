# Cupom Automático

**Gerador de links de afiliado para Windows** · Versão 2.1.0 · Avaliação privada

Cole a URL de um produto no PC, confira a loja e copie a indicação vinculada à sua conta. O mesmo gerador pode responder a pedidos no WhatsApp quando a integração está autorizada e ativa. A ferramenta não administra estoque, vendas ou entregas. A plataforma de afiliados decide quais compras geram comissão.

[Baixar versão para avaliação](https://github.com/NicolasLacerdaF/Cupom-Automatico/releases/tag/v2.1.0) · [Guia de uso](docs/GUIA.md) · [API local](docs/API.md) · [Arquitetura](docs/ARQUITETURA.md) · [Distribuição](docs/DISTRIBUICAO.md)

## Comece pelo PC

1. Instale o [Node.js](https://nodejs.org/) 24 com npm. Baixe o anexo **Cupom-Automatico-2.1.0.zip** da versão privada e extraia a pasta inteira.
2. Abra **Iniciar.bat**. A primeira execução instala as dependências pela internet. Deixe a janela aberta e acesse o [painel local](http://127.0.0.1:3333/).
3. Em **Contas**, configure apenas as lojas que usa. Para um teste sem contas, abra **Sem API**, cole `https://shopee.com.br/product/123/456` e clique em **Preparar links**. Esse exemplo fictício serve para conferir a identificação da loja.
4. Em **Gerador**, cole o link completo de um produto real, gere a indicação e confira a conta e o destino. **Copiar mensagem** inclui o aviso de comissão. O envio pelo PC é manual.

**A primeira instalação começa vazia.** Cada afiliado usa suas próprias contas. O aplicativo funciona com o WhatsApp desconectado. O ZIP contém código legível e exige Node.js, mesmo quando o destinatário não tem acesso ao repositório.

## O que cada loja permite fazer no aplicativo

| Loja | Como obter a indicação | Limite a considerar |
| --- | --- | --- |
| Amazon Brasil | O app combina o ASIN e o ID de rastreamento terminado em `-20`. | A checagem local não confirma a titularidade da tag ou a elegibilidade da compra. |
| Magalu | A integração consulta a vitrine e solicita o OneLink para o SKU. | A plataforma precisa reconhecer o promotor, a vitrine e o produto. |
| Shopee | Use a Open API aprovada ou prepare até cinco itens para emissão no portal. | O login no navegador, por si só, não dá acesso à API. O bot pode reutilizar indicações confirmadas. |
| Mercado Livre | Prepare até cinco itens no PC, gere no portal e importe os links na mesma ordem. | Divulgação manual pelo PC, inclusive para indicações salvas. |
| TikTok Shop | Use credenciais e permissão de criador ou salve uma indicação gerada pelo criador. | O acesso à central de vendedores não habilita a integração de criador. |

O lote aceita **uma loja por vez**. Confirme cada par de produto e link curto. Ao trocar de conta, revise as indicações salvas antes de retomar o uso. O vínculo manual tem prioridade sobre a API.

### WhatsApp opcional

O bot começa desligado. Para experimentar, siga o [roteiro de vinculação](docs/GUIA.md#whatsapp-opcional), prefira o comando `/link` e responda apenas a quem pediu. A integração via [Baileys](https://baileys.wiki/faq) é não oficial e traz risco de restrição da conta.

- **Desligar bot** pausa as respostas e mantém o PC funcionando.
- **Desligar app** suspende o gerador e desconecta o WhatsApp. O painel permite religar com o bot pausado.
- **Encerrar servidor** fecha o processo. Para revogar uma sessão vinculada, use o celular.

## Para desenvolver

Use uma cópia separada da instalação de uso. No PowerShell, na raiz do repositório clonado, execute os comandos abaixo.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd start
```

Abra `http://127.0.0.1:3333/`. Se outra instância já usa essa porta, defina `$env:PORTA = '3334'` antes de iniciar. O servidor atende apenas o computador local e não possui autenticação de usuários. Mantenha a porta fora da rede.

| Assunto | Onde consultar |
| --- | --- |
| Configuração, exemplos, bot e erros comuns | [Guia do afiliado](docs/GUIA.md) |
| Fluxo de conversão, módulos, persistência e integração de novas lojas | [Arquitetura](docs/ARQUITETURA.md) |
| Rotas HTTP, exemplos PowerShell e códigos de erro | [API local](docs/API.md) |
| Credenciais, QR, dados pessoais e incidentes | [Segurança](SECURITY.md) |
| Validação, ZIP, atualização, reversão e plano comercial | [Distribuição e comercialização](docs/DISTRIBUICAO.md) |
| Mudanças da versão | [Histórico](CHANGELOG.md) |

O projeto é privado, com publicação no npm desativada e sem licença aberta. Antes de oferecer uma versão paga, revise as autorizações dos programas, os direitos de uso das dependências e os termos para clientes. A versão atual atende um perfil local de afiliado por instalação.
