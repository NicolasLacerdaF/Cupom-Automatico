# Distribuição e comercialização

## Uso exclusivo do titular na versão 3.0.1

O código permanece público para consulta. A [licença proprietária](../LICENSE.txt) reserva o uso a Nicolas Lacerda. Não ofereça instaladores ou acesso à API para testes de terceiros sem contrato individual escrito. O fluxo automático valida os pacotes sem publicar anexos. As próximas etapas de distribuição comercial dependem da [definição de contratos](DIREITOS.md).

O instalador local **Cupom-Automatico-3.0.1-win-x64.exe** inclui Node.js x64 e dependências de produção. Requer Windows 10 ou 11 x64 e .NET Framework 4.8. Ele funciona sem baixar pacotes e não registra o Node no sistema. As integrações online ainda dependem de internet.

A prévia não possui assinatura digital. O Windows pode exibir um aviso de fornecedor desconhecido. Compare a soma com a publicada pelo responsável em uma fonte confiável. O SHA-256 verifica os bytes do download. Para distribuição comercial, avalie a assinatura do instalador, do desinstalador e do iniciador.

```powershell
$arquivo = 'Cupom-Automatico-3.0.1-win-x64.exe'
$esperado = ((Get-Content -LiteralPath "$arquivo.sha256" -Raw) -split '\s+')[0]
if ((Get-FileHash -LiteralPath $arquivo -Algorithm SHA256).Hash -ne $esperado) {
    throw 'Arquivo divergente. Interrompa a instalação e solicite outra cópia.'
}
```

O [guia do afiliado](GUIA.md) explica a primeira execução. A instalação é por usuário. O painel abre em `http://127.0.0.1:3334/`. Para sair, use a bandeja ou **Encerrar servidor**. Fechar a aba mantém o serviço ativo.

## Montar uma versão

O computador de compilação usa Windows x64, .NET Framework 4.8 com o compilador C#, PowerShell 7.2 ou superior, Node.js 24, npm, Git e internet. O cliente precisa apenas dos requisitos indicados acima. Compile em um clone limpo e revise o [inventário de segurança](../SECURITY.md).

```powershell
git status --short
node scripts/verificar-repo.js
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd test
npm.cmd audit --omit=dev
npm.cmd run build:windows
npm.cmd run test:windows
```

- [instalador.ps1](../scripts/instalador.ps1) usa a lista do [empacotador](../scripts/empacotar.ps1), exclui o arquivo BAT e instala dependências em uma pasta nova. A instalação de uso, seus dados e o diretório de dependências local ficam fora da montagem.
- Os arquivos de compilação em `dist/toolchain` usam a distribuição [Node.js 24.24.0](https://nodejs.org/dist/v24.24.0/SHASUMS256.txt) e o [NSIS portátil 3.13](https://community.chocolatey.org/packages/nsis.portable/3.13.0). Os ZIPs e o executável do Node têm SHA-256 fixado no script. Ao atualizar, confira os hashes nas fontes, revise as licenças e rode os testes.
- [avisos.js](../scripts/avisos.js) reúne os avisos das dependências em `app\LICENCAS.txt`. A licença do runtime fica em `app\runtime\LICENSE.txt`. O JavaScript continua legível na pasta de instalação.
- [Launcher.cs](../installer/Launcher.cs) inicia o runtime por caminho absoluto e abre o navegador após conferir a instância local. [setup.nsi](../installer/setup.nsi) cria atalhos, registra a instalação no perfil do Windows e gera um desinstalador com lista explícita de arquivos.
- [testar-instalador.ps1](../scripts/testar-instalador.ps1) usa `/S /TESTE` em pasta temporária com registro e atalhos separados. Remova o aplicativo da bandeja antes do teste para liberar a porta 3334. O script confere o processo e a conversão fictícia sem Node no PATH, a reinstalação e a persistência dos dados após remoção. Ele não abre o navegador nem conecta o WhatsApp.
- O ZIP opcional para desenvolvimento usa `.\scripts\empacotar.ps1` e `.\scripts\testar-instalacao.ps1`. Ele requer Node instalado e usa a porta 3333 por padrão.

### Revisão de entrega

1. Atualize as versões do manifesto e do lockfile, a interface, os guias e o [histórico](../CHANGELOG.md). Use uma nova tag para uma nova distribuição. O compilador preserva os anexos que já existirem em `dist`.
2. Confira a [validação do Windows](../.github/workflows/validar.yml) e teste em uma máquina limpa antes de ampliar a distribuição. Verifique visualmente o assistente, os atalhos, o navegador e as ações na bandeja.
3. Confira se o resumo SHA-256 de `app\LICENSE.txt` corresponde ao de `LICENSE.txt` na raiz da revisão. Guarde o executável e o arquivo `.sha256` sob controle do titular. Uma futura entrega individual deve usar um canal privado. Nunca distribua pastas de trabalho, caches ou um ZIP personalizado.
4. Para validar uma loja no piloto, confira o destino e a atribuição com uma conta autorizada. Uma resposta HTTP de sucesso não comprova comissão.

## Atualizar e reverter

1. Desligue o bot e desconecte o WhatsApp. Encerre o programa antes de instalar outra versão. Preserve um backup privado dos dados e mantenha o instalador da versão anterior.
2. A versão 2.x guarda `data` ao lado de seu código. O instalador 3.0 começa com um perfil separado. Recadastre os identificadores e os acessos, revise as indicações manuais e vincule o aparelho apenas se desejar. Não execute dois bots na mesma conta.
3. Para reinstalar a versão 3, execute o instalador novamente. O programa fica em `%LOCALAPPDATA%\Programs\CupomAutomatico`. O perfil em `%LOCALAPPDATA%\CupomAutomatico\data` persiste entre instalações e também após remover o programa pela lista de aplicativos do Windows.
4. Se precisar reverter, encerre o aplicativo, preserve os dados atuais e recupere a versão anterior com a cópia de dados correspondente. Não reutilize arquivos migrados em uma versão antiga. Para revogar o WhatsApp, remova o aparelho pelo celular.

## Caminho até uma oferta paga

A primeira opção a avaliar é uma instalação por afiliado, com suporte definido por versão. Isso aproveita o armazenamento local existente. Uma assinatura ou operação em nuvem exige decisões de produto, privacidade e infraestrutura adicionais.

| Etapa | Entrega e critério de aprovação |
| --- | --- |
| Piloto no PC | Um avaliador instala sem ajuda em Windows limpo, identifica a loja, gera ou importa a indicação, verifica a conta de destino e consegue atualizar e voltar à versão anterior. Meça o tempo até o primeiro link válido e registre falhas por loja, sem coletar URLs ou contatos por padrão. |
| Direitos de uso | Defina titularidade do código e da marca, licença para o cliente, número de instalações, política de atualização, suporte e cancelamento. Confira licenças, avisos e permissões dos componentes diretos e transitivos. Submeta os termos a revisão jurídica antes da venda. |
| Programas de afiliados | Confirme os termos em vigor de cada programa, admissão do cliente, canais permitidos, regras de publicidade, uso comercial da API e geração de links para terceiros. Restrinja a oferta às modalidades autorizadas. Não prometa aprovação automática, vendas ou descontos. |
| Privacidade | Mapeie dados e provedores, finalidade, base legal, retenção, exclusão, responsabilidades, resposta a incidentes e canal do titular. Valide o processo à luz da [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm). Use o [inventário técnico](../SECURITY.md) como ponto de partida. |
| WhatsApp | Para uma oferta comercial, avalie a [plataforma oficial da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform), autorizações por cliente, consentimento e saída, limites e custos. Até lá, priorize o PC no piloto. A conexão Baileys é experimental e não oficial. |
| Instalação comercial | Avalie instalador assinado, canal autenticado de atualização, verificação da assinatura, controle de ativação, separação de dados por conta, recuperação de acesso e suporte limitado a dados sanitizados. Teste instalação sem permissões administrativas, atualização e remoção. |
| Operação | Defina preço, custos de suporte e serviços externos, faturamento, política de reembolso e prazo de correção. Documente quem suspende uma integração em caso de mudança de termos ou falha de atribuição. |

### Propriedade e dependências

O [manifesto](../package.json) aponta para `SEE LICENSE IN LICENSE.txt`. O campo `private` impede a publicação pelo npm. A visibilidade do repositório é controlada separadamente no GitHub. Consulte a [orientação do GitHub sobre licenças](https://docs.github.com/pt/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) e a [documentação do npm](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/).

Para listar as dependências travadas e a licença declarada por versão, execute o comando abaixo. Antes da distribuição comercial, revise os arquivos de licença e avisos nos próprios pacotes, inclusive dos componentes incorporados pelo instalador.

```powershell
node -e "const p=require('./package-lock.json').packages; for(const [path,d] of Object.entries(p)) if(path) console.log(path,d.version,d.license || 'revisar')"
```

### Se o produto virar um serviço online

Mantenha a API atual restrita ao computador. Uma versão hospedada precisa de autenticação de usuários, autorização por operação e isolamento de contas. Inclua a identidade do afiliado nas chaves de vínculos e filas, mantenha segredos separados por cliente, assine e valide webhooks conforme os provedores e teste tentativas de acesso cruzado. Planeje limites de uso, auditoria sem segredos, exportação, exclusão, backups e restauração. A aprovação exige que uma conta nunca receba, leia ou envie uma indicação de outra.
