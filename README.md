# Cupom Automático

**Gerador local de links de afiliado para Windows** · 3.0.1 · Português do Brasil

> **© 2026 Nicolas Lacerda · Todos os direitos reservados.** O uso do aplicativo é exclusivo de [Nicolas Lacerda](https://github.com/NicolasLacerdaF). Terceiros precisam de contrato individual escrito. O repositório é público para consulta, com as permissões previstas nos termos do GitHub. Consulte a [licença proprietária](LICENSE.txt) antes de qualquer uso.

[Guia de uso](docs/GUIA.md) · [Arquitetura](docs/ARQUITETURA.md) · [API](docs/API.md) · [Segurança](SECURITY.md) · [Licenciamento](docs/DIREITOS.md) · [Histórico](CHANGELOG.md)

## O que o aplicativo faz

O Cupom Automático transforma um link de produto em uma indicação vinculada à conta de afiliado configurada. O titular pode colar o endereço no PC ou receber um pedido pelo WhatsApp. O aplicativo identifica a loja, mantém a referência do produto e prepara uma mensagem com aviso de comissão.

O nome do projeto vem da primeira versão. A ferramenta não cria cupons de desconto, vende produtos, processa pagamentos ou calcula comissões. A plataforma confirma as compras elegíveis e a remuneração.

### Exemplo no computador

Com o identificador fictício `exemplo-20` configurado na Amazon Brasil, o gerador produz a seguinte transformação.

| Etapa | Exemplo fictício |
| --- | --- |
| Entrada | `https://www.amazon.com.br/dp/B012345678` |
| Produto reconhecido | ASIN `B012345678` |
| Indicação | `https://www.amazon.com.br/dp/B012345678?tag=exemplo-20` |

A cópia no PC não dispara mensagens. Quando não há autorização de API ou vínculo salvo, o aplicativo orienta o operador a concluir a etapa pendente.

## Como funciona em cada plataforma

| Plataforma | Origem da indicação | Verificação necessária |
| --- | --- | --- |
| **Amazon Brasil** | Combinação local do ASIN com o ID de rastreamento terminado em `-20`. | Conferir a titularidade da tag. A validação local só confere o formato. |
| **Magalu** | Consulta da vitrine e criação de OneLink para o SKU, ou vínculo manual salvo. | Conferir vitrine, promotor e produto. |
| **Shopee** | Open API aprovada ou indicação emitida pelo operador no portal e importada no PC. | O login no navegador não concede acesso à API. Validar cada par de produto e link curto. |
| **Mercado Livre** | Gerador oficial e importação assistida no computador. | Divulgação manual pelo PC, inclusive para indicações já salvas. |
| **TikTok Shop** | API autorizada de criador ou indicação salva manualmente. | Confirmar as permissões do programa de criadores. Uma conta de vendedor é insuficiente. |

**Lotes sem API** · Shopee e Mercado Livre aceitam de um a cinco produtos da mesma loja por lote. O operador gera os links no portal, confere a ordem e confirma a importação. O app não lê cookies do navegador. Um vínculo salvo tem prioridade sobre a API. Ao trocar de conta, confira o histórico antes de voltar a gerar indicações.

## Operação pelo titular

| Modalidade | Como iniciar | Painel | Dados locais |
| --- | --- | --- | --- |
| Instalação Windows x64 | Menu Iniciar → Cupom Automático | `127.0.0.1:3334` | `%LOCALAPPDATA%\CupomAutomatico\data` |
| Código-fonte ou ZIP | `Iniciar.bat` ou `npm.cmd start` | `127.0.0.1:3333` por padrão | `data` na pasta do projeto |

O instalador inclui Node.js 24.24.0 e dependências de produção. Requer Windows 10 ou 11 x64 com .NET Framework 4.8 ou superior. Uma instalação nova começa com as contas vazias, sem bot ativo. Para quem tem autorização, o [guia de uso](docs/GUIA.md) explica configuração, teste sem contas, vínculos e solução de problemas.

O servidor aceita conexões locais. Outros programas no PC podem operar a API. Não exponha a porta na internet. A integração opcional com WhatsApp usa [Baileys](https://baileys.wiki/faq), é não oficial e traz risco de restrição da conta. Ative respostas somente para pedidos de indicação.

- **Desligar bot** pausa as respostas e mantém o gerador disponível.
- **Desligar app** suspende a geração e desconecta o WhatsApp. O painel permanece disponível.
- **Encerrar servidor** termina o processo. Fechar a aba mantém o aplicativo ativo.

## Mapa do projeto

| Parte | Arquivos principais | Referência |
| --- | --- | --- |
| Interface e controles | `public/`, `server.js` | [Guias e solução de problemas](docs/GUIA.md) |
| Conversão e lotes | `link.js`, `lotes.js`, `magalu.js`, `shopee.js`, `tiktok.js` | [Fluxo e módulos](docs/ARQUITETURA.md) |
| API HTTP local | `server.js` | [Contratos, exemplos e códigos de erro](docs/API.md) |
| Mensagens e conexão | `bot.js`, `whatsapp.js` | [Comportamento do WhatsApp](docs/GUIA.md#whatsapp-opcional) |
| Dados e credenciais | `settings.js`, `vault.js` | [Segurança e privacidade](SECURITY.md) |
| Windows e distribuição | `installer/`, `scripts/` | [Compilação, instalação e reversão](docs/DISTRIBUICAO.md) |
| Verificação | `test/`, `.github/workflows/validar.yml` | [Validação no Windows](.github/workflows/validar.yml) |

### Manutenção autorizada

Em uma cópia separada da instalação de uso, com Node.js 24 e npm, execute no PowerShell a partir da raiz do projeto.

```powershell
npm.cmd ci --ignore-scripts
node scripts/verificar-repo.js
npm.cmd test
```

A suíte utiliza dados fictícios e integrações simuladas. Os testes cobrem regras de conversão, limites de envio, persistência e rotas locais. O fluxo de validação também compila o instalador e verifica o uso do Node incluído. Nenhum teste confirma o pagamento de comissão.

## Direitos e contato

A [licença](LICENSE.txt) reserva os direitos sobre os componentes originais do projeto. Os componentes externos permanecem sujeitos às respectivas licenças. Não há licença pública para uso pessoal ou comercial do aplicativo. Para tratar de um contrato individual, procure [@NicolasLacerdaF](https://github.com/NicolasLacerdaF) e combine um canal privado. Não envie senhas, tokens ou documentos pessoais em issues.

Leia [Direitos, escopo e contratos](docs/DIREITOS.md) para entender o que o acesso público permite e como os avisos acompanham o aplicativo.
