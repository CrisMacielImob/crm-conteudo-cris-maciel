# Central de Conteúdo, Cris Maciel

Ferramenta interna de gestão do pipeline de produção de conteúdo de marketing.
Arquivos estáticos (`index.html`, `sistema.js`, `cap.js`, `sistema.css`), sem build, que fala direto com um
banco Supabase.

Sem o Supabase configurado, o app continua funcionando sozinho, salvando só
no navegador local (útil para testar antes de publicar).

## Para decidir e Produções

**Para decidir** é a fila única do que espera o OK do Breno: post, pauta,
mensagem para corretor, relatório e gasto acima do teto. Cada item tem Aprovar,
Pedir ajuste e Recusar, com alguns segundos para desfazer.

**Produções** mostra cada post em uma de cinco fases: Entrada, Em produção,
Aguardando aprovação, Agendado e Publicado. Post que já está no Metricool sem o
OK do Breno aparece em Aguardando aprovação, não em Agendado. É também o antigo
Quadro: busca, filtro, metas e novo conteúdo ficam no topo, e o card muda de fase
arrastando ou pelo "Mover para" da ficha. Mover para Agendado ou Publicado exige
o OK.

O OK do Breno vale para o conteúdo que ele viu. Mudar legenda, capa ou mídia
depois devolve o post para a fila; mudar só a data ou a hora, não.

Aprovar ou recusar aqui não mexe no Metricool. O que o Mac Mini e o Claude
precisam ler e escrever está em [docs/ROTINAS.md](docs/ROTINAS.md).

Em `localhost` (ou com `?previa` no endereço) a Central lê os cards de verdade e
não grava nada.

## CAP

As duas linhas do Marketing no CAP, por corretor e por mês: 8 posts de feed com o
@crismacielimob marcado e 6 avaliações no Google que citem o corretor pelo nome.
Apelido, avaliação sem nome e collab com marcação vão para Para decidir e só
contam depois da resposta. O resumo para a Sandra também passa por lá; a Central
não envia nada. A lista de corretores fica no começo de `cap.js`.

## O material que não é vídeo

Além das quatro classificações de vídeo existe **Outros**: panfleto, foto à
parte, arte de campanha. Esse trabalho
sempre existiu e vivia fora do quadro; agora entra como card, com checklist
próprio (briefing definido, arquivo anexado) e sem meta mensal, porque meta
mede o que a agenda de gravação precisa produzir e isso aqui nasce de demanda
avulsa.

## Material anexado

Dentro do **Kit de publicação** o card tem uma área de anexos: imagem, PDF ou
documento, até 25 MB cada. Imagem e PDF abrem **dentro do site**, na mesma tela
onde está o botão de liberar, inclusive em **Para decidir**. Aprovar
material que só existe como link no WhatsApp é aprovar no escuro.

O que não sobe (vídeo grande, pasta do Drive, Canva aberto para edição) entra
como **anexo por link**: fica registrado no card, só não abre aqui dentro.

Duas regras valem a pena saber:

- Card classificado como **Outros** não fica pronto sem arquivo anexado, e em
  compensação não pede capa: ali o arquivo *é* a peça.
- Trocar ou remover o material depois de liberado **derruba a liberação**, pelo
  mesmo motivo que trocar a capa derruba: o aval era sobre o pacote antigo.

## Conversa sobre o material

Embaixo do kit, cada card tem uma conversa com os pedidos de mudança e os ajustes,
em ordem. **Pedir ajuste** derruba a aprovação e devolve o card; **pedido de
mudança** é recado e não trava nada.

## As duas travas de aprovação

As duas são do Breno, o único que usa a Central. Não há perfis.

**1. Pauta, antes de gravar.** Depois de gravado não adianta mais discordar do
gancho.

**2. Publicação, antes de postar.** Com o kit completo (título, descrição, capa e
data), o post entregue vai sozinho para Aguardando aprovação.

Em qualquer uma dá para **pedir ajuste** com um texto dizendo o que mudar. O
pedido fica visível no card até ser atendido.

### O que a trava não faz

Ela impede o avanço manual, não a realidade. Se a data de publicação chegar e
a automação mover o card sozinho, ele vai para Publicado do mesmo jeito e fica
marcado como **furo**, visível no card, na faixa de alerta e no relatório. O
quadro não finge que a gravação não aconteceu só porque ninguém clicou em
aprovar. Registrar o aval depois fecha o furo.

Card criado já numa etapa adiantada é registro retroativo, não furo: nunca
existiu o momento de aprovar. O mesmo vale para os cards que já estavam no
quadro antes das travas existirem.

### Fechar o ciclo

O card publicado aceita uma leitura de resultado (abaixo, dentro ou acima do
esperado) e uma linha explicando o porquê. Entra no relatório.

## Colocar a nuvem no ar

### 1. Criar o projeto no Supabase

1. Crie uma conta gratuita em supabase.com e um novo projeto.
2. No painel do projeto, abra "SQL Editor", cole o conteúdo de
   `supabase/schema.sql` e rode. Isso cria as tabelas `cards`, `ideas`, `decisoes`,
   `cap_itens` e `registro`,
   liga o realtime e libera leitura/escrita sem exigir login.
3. Em "Project Settings" e depois "API", copie a "Project URL" e a chave
   "anon public".
4. Abra `config.js` e preencha:
   ```js
   window.SUPABASE_URL = 'cole a Project URL aqui';
   window.SUPABASE_ANON_KEY = 'cole a chave anon aqui';
   ```

A partir daí, todo mundo que abrir o link publicado enxerga e edita o
mesmo quadro em tempo real.

> **Atualizando um banco que já existe:** rode `supabase/schema.sql` inteiro
> de novo no SQL Editor. Ele é seguro de repetir, não apaga nada, só
> acrescenta o que falta. Enquanto as colunas das aprovações não
> existirem, o quadro continua funcionando normal e aparece uma faixa no topo
> avisando; as aprovações ficam bloqueadas nesse período, porque aprovação que
> não salva é pior do que aprovação nenhuma. O mesmo vale para os anexos.
>
> O arquivo também cria o bucket **anexos** no Storage, que é onde os arquivos
> ficam. Se esse bloco falhar por falta de permissão, nada mais quebra: crie o
> bucket à mão em *Storage > New bucket*, com o nome `anexos` e a opção
> **Public** marcada. Sem ele dá para anexar por link, só não dá para subir
> arquivo, e a faixa no topo avisa.

### 2. Publicar num link fixo

Sem servidor próprio, sem build, é só hospedar o `index.html` (mais
`config.js`) como arquivo estático. Duas opções simples e gratuitas:

**GitHub Pages**
1. Crie um repositório no GitHub e suba este projeto:
   ```bash
   git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
   git push -u origin master
   ```
2. Nas configurações do repositório, aba "Pages", selecione a branch
   `master` e a pasta raiz.
3. O link fica em `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`.

**Vercel ou Netlify**
1. Conecte o repositório do GitHub direto no painel do Vercel ou Netlify.
2. Não precisa configurar build nem comando de start, é um site estático.
3. Cada um desses serviços gera um link fixo próprio na hora.

### 3. Backup

O botão "Exportar backup" no rodapé continua funcionando mesmo com o
Supabase ligado, gerando um JSON com todos os cards e ideias, como
válvula de escape independente do banco.

## Estrutura

- `index.html`: aplicativo completo (interface, regras de negócio, camada
  de sincronização).
- `sistema.js` e `sistema.css`: Para decidir e Produções.
- `cap.js`: CAP.
- `docs/MAC-MINI.md` e `rotinas/central.py`: como o Mac Mini trabalha na Central.
- `config.js`: credenciais do projeto Supabase.
- `supabase/schema.sql`: schema das tabelas, o bucket dos anexos, realtime e
  políticas de acesso.

## Relatório

Além dos modelos que já existiam, dois recortes novos: **Esperando aprovação**,
com o que está parado numa das travas, e **Passou sem aprovação**, com o que
andou sem alguém liberar. O resumo em números traz as duas contagens, e cada
conteúdo sai com a situação da aprovação e a leitura de resultado.

## Gravações, Planejamento e CAP trimestral

Ficam em `plano.js` e `cap.js`, com as tabelas de `supabase/plano-2027.sql`. Ao
contrário do resto, pedem login: quem entra está na tabela `equipe`, e o banco decide o
que cada um vê. A ordem para ligar está no começo do SQL. O link para os corretores é o
endereço da Central com `#gravacoes` no fim.
