# O que o Mac Mini e o Claude escrevem na Central

Regra central: **só agenda o que estiver aprovado pelo Breno no card.** Nenhuma
rotina escreve em `aprov.pub.breno`. Esse campo é só do clique dele.

Quem trabalha por aqui começa pelo [guia do Mac Mini](MAC-MINI.md) e grava com
`rotinas/central.py`, que já aplica estas regras.

## Post (tabela `cards`)

1. Material chegou: `fase = 'entrada'`.
2. Começou a montar: `fase = 'producao'`, `autor = 'mac-mini'` ou `'claude'`.
3. Pronto para o Breno: preencher `pub_descricao` (com as hashtags), `pub_capa`,
   `previa`, `areas`, `pub_hora`, `creditos`, `regras`, e `fase = 'aguardando'`.
4. Antes de agendar, ler o card de novo. Só segue se **todas** valerem:
   - `aprov.pub.breno.via` é `'central'`;
   - não existe `aprov.pub.recusa`;
   - legenda, título, capa, anexos e prévia são os mesmos de
     `aprov.pub.breno.visto` (campo vazio em `visto` não conta).
5. Agendou: `link` do Metricool e `fase = 'agendado'`. Saiu: `fase = 'publicado'`.

Reagendar data ou hora não derruba o OK. Mudar legenda, capa ou mídia derruba, e
o post volta sozinho para a fila.

**Pediu ajuste:** há um item em `ajustes` com `gate = 'pub'` e sem `resolvidoEm`.
Corrigir, gravar `resolvidoEm` (milissegundos) nesse item e voltar `fase` para
`'aguardando'`. Se já estava no Metricool, virar rascunho lá
(`draft: true`) e limpar `link` até o novo OK.

**Recusou:** há `aprov.pub.recusa`. Se estava no Metricool, virar rascunho lá e
limpar `link`. Não remontar sem pedido.

Formatos:

- `previa`: `[{ "tipo": "folha|imagem|video", "url": "https://…", "capa": "https://…", "nome": "" }]`
- `regras`: `[{ "regra": "Nada repetido na capa", "ok": true, "nota": "" }]`
- `aviso_corretor`: `{ "status": "avisado|pendente", "at": 1800000000000 }`

Atualizar só os campos que mudaram, nunca a linha inteira.

## Mensagem, relatório e gasto (tabela `decisoes`)

Inserir com `tipo`, `titulo`, `texto`, `dados`, `criado_por` e, se houver, `prazo`.
Só executar quando `status = 'aprovado'`, e então gravar `dados.executado_em`. Em `'ajuste'`, ler `resposta`, corrigir
e inserir um item novo. Em `'recusado'`, parar.

## CAP (tabela `cap_itens`)

Toda segunda, registrar o que é novo; no último dia do mês, às 17h, a rodada
final. Uma linha por post ou por avaliação:

- `tipo`: `'post'` ou `'avaliacao'`; `data`: dia da publicação, horário de Brasília.
- `corretores`: o @ do Instagram sem arroba, como em `cap.js`. Avaliação que cita
  dois corretores leva os dois.
- `externo_id`: link do post ou código da avaliação, para não contar duas vezes.
- `texto`, `cliente`, `url`: o que permite conferir depois.

`status` é `'conta'` só no caso claro: post de feed (foto, carrossel, Reel, vídeo)
com o @crismacielimob **marcado** na publicação, ou avaliação positiva com o nome
do corretor. Menção na legenda, story e collab sem marcação são `'nao_conta'`.
Apelido, avaliação sem nome, collab com marcação e Reel em que não deu para ver a
marcação são `'pendente'`, com o porquê em `motivo`. Quem já foi resolvido pelo
Breno não volta a ser escrito pela rotina.

## Limite conhecido

A Central não tem login: a chave pública permite escrever em qualquer campo.
Quem garante a regra acima é a rotina segui-la, não o banco.
