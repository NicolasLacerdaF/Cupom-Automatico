# Distribuição e comercialização

## O que entregar na avaliação

A versão 2.1.0 roda no Windows, com Node.js 24, npm e internet para instalar dependências e consultar lojas. Cada avaliador precisa de uma pasta privada e das próprias contas. O PC deve ficar ligado e o processo precisa continuar aberto para o bot responder. O pacote contém JavaScript legível. Ainda não há instalador assinado, licença de cliente, cobrança, atualização automática ou ambiente hospedado.

O repositório e suas versões são privados. Para um piloto autorizado, forneça ao avaliador apenas o ZIP de uso e a soma SHA-256 por um canal de acesso controlado. Não conceda acesso ao repositório inteiro só para instalar o aplicativo. Quem receber o ZIP poderá ler o código incluído.

### Conferir o download

Baixe os dois anexos da mesma versão. No PowerShell, na pasta de download, compare a soma com a referência publicada pelo responsável pela versão.

```powershell
$zip = 'Cupom-Automatico-2.1.0.zip'
$esperado = ((Get-Content -LiteralPath "$zip.sha256" -Raw) -split '\s+')[0]
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $esperado) {
    throw 'Arquivo divergente. Interrompa a instalação e solicite outra cópia.'
}
```

Um hash confere os bytes. Obtenha o valor esperado de uma origem confiável. Extraia em uma pasta nova e siga o [guia do afiliado](GUIA.md). Evite descompactar sobre uma instalação configurada.

## Montar uma versão

Trabalhe em um clone limpo do commit aprovado. Guarde a instalação de uso em outra pasta. Antes de uma nova versão, atualize a versão do `package.json` e do `package-lock.json`, o [histórico](../CHANGELOG.md), os nomes dos anexos e os links do [README](../README.md). Use uma nova tag quando o conteúdo mudar.

```powershell
git status --short
node scripts/verificar-repo.js
npm.cmd ci --ignore-scripts --no-fund --no-audit
npm.cmd test
npm.cmd audit --omit=dev
.\scripts\empacotar.ps1 -Listar
.\scripts\empacotar.ps1
.\scripts\testar-instalacao.ps1
```

Pare e investigue qualquer falha antes de publicar. O [fluxo do GitHub Actions](../.github/workflows/validar.yml) usa Windows e Node 24, valida os arquivos do índice, instala as dependências, roda a suíte e testa o pacote. A revisão de avisos do npm e a publicação da versão são etapas separadas. O fluxo não precisa de credenciais das lojas.

- [verificar-repo.js](../scripts/verificar-repo.js) verifica arquivos versionados, alguns padrões de segredo, versões, origens das dependências e links locais da documentação. Ao criar um arquivo novo, adicione-o ao índice antes de testar.
- [empacotar.ps1](../scripts/empacotar.ps1) usa uma lista explícita. Inclua ali qualquer novo recurso necessário em tempo de execução. A saída em `dist/` contém o ZIP e seu `.sha256`. Uma montagem diferente não sobrescreve o pacote existente. Versões distintas do PowerShell podem comprimir de formas diferentes.
- [testar-pacote.ps1](../scripts/testar-pacote.ps1) compara cada entrada com a origem e detecta dados extras, arquivos ausentes e adulteração. Pode ser executado separadamente.
- [testar-instalacao.ps1](../scripts/testar-instalacao.ps1) inclui essa verificação, extrai o ZIP em pasta temporária, instala as dependências e testa o painel em porta local livre. Usa contas em branco, uma tag fictícia, uma fila Shopee e os controles do gerador. Não aciona o WhatsApp.

### Revisão de entrega

1. Confirme que a árvore do commit está limpa e que a validação do GitHub terminou com sucesso. Confira os avisos das dependências e os arquivos da lista de inclusão.
2. Crie uma versão preliminar privada para a tag `vX.Y.Z` apontando ao commit revisado. Anexe exclusivamente o ZIP de `dist/` e o respectivo checksum. Nunca compacte a pasta de uso no Explorador.
3. Confira a soma do anexo recebido com `Get-FileHash`. Registre tag, commit, hash, versões de Windows e Node, limitações e canal de suporte. Mantenha a versão anterior disponível para reversão.
4. Para aprovar uma loja no piloto, use uma conta autorizada, confira o destino e o identificador no portal e registre o resultado sem dados pessoais. Uma URL montada ou uma resposta HTTP bem-sucedida não prova atribuição de comissão.

## Atualizar e reverter

1. Desligue o bot, desconecte o WhatsApp e encerre o servidor. Garanta que nenhuma outra instância está gravando na mesma pasta.
2. Mantenha uma cópia privada protegida da instalação anterior e de `data/`. Essa cópia contém material de acesso e nunca acompanha o ZIP distribuído.
3. Valide a nova versão em pasta vazia. Encerre o servidor de teste. Na mesma máquina e com o mesmo usuário, copie a pasta `data/` preservada para a nova instalação, sem substituir o backup. Em outra conta ou máquina, prefira recadastrar os acessos e parear novamente.
4. Confira identificadores, vínculos e preferências. Teste uma indicação no PC e só então decida se deve reativar a conexão e as respostas.
5. Se houver falha, encerre a versão nova e retome a instalação anterior com os dados originais. Não use o banco já migrado com a versão anterior. Registre alterações realizadas depois do backup para recuperar manualmente o que for necessário.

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

O [manifesto](../package.json) marca o pacote como privado e `UNLICENSED`. Não há autorização aberta de redistribuição do código próprio. Isso não substitui um contrato comercial nem altera as licenças de terceiros. Consulte a [orientação do GitHub sobre licenças](https://docs.github.com/pt/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) e a [documentação do npm](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/).

Para listar as dependências travadas e a licença declarada por versão, execute o comando abaixo. Antes da distribuição comercial, revise os arquivos de licença e avisos nos próprios pacotes, inclusive de componentes que um futuro instalador incorporar.

```powershell
node -e "const p=require('./package-lock.json').packages; for(const [path,d] of Object.entries(p)) if(path) console.log(path,d.version,d.license || 'revisar')"
```

### Se o produto virar um serviço online

Mantenha a API atual restrita ao computador. Uma versão hospedada precisa de autenticação de usuários, autorização por operação e isolamento de contas. Inclua a identidade do afiliado nas chaves de vínculos e filas, mantenha segredos separados por cliente, assine e valide webhooks conforme os provedores e teste tentativas de acesso cruzado. Planeje limites de uso, auditoria sem segredos, exportação, exclusão, backups e restauração. A aprovação exige que uma conta nunca receba, leia ou envie uma indicação de outra.
