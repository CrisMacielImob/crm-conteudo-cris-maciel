# Planejamento mensal de marketing

Para o Claude do Mac Mini. Todo mês você monta o plano do mês seguinte da Cris
Maciel Consultoria Imobiliária. Ele é o norte da equipe: quem lê precisa saber o que
fazer, como, quem faz, quanto custa e por quê. Leem o Breno, a Cris, o Enzo, a Sandra
e o filmmaker, que não são técnicos.

## Quando

| Dia | O que acontece |
|---|---|
| 10 | Você começa a juntar os números e a pesquisa. |
| 18 | O plano do mês seguinte está na Central, marcado como pronto. |
| 20 | Prazo do Breno para aprovar. Sobram 10 dias para marcar as gravações. |

## De onde tirar

1. **Nossos números:** Metricool, marca `7879159`. Compare os últimos 90 dias com os
   90 anteriores. Olhe o perfil no Instagram também, com calma: número não mostra
   capa confusa nem legenda ruim.
2. **Anúncios:** Meta e Google, se a conta estiver conectada. Se não estiver, diga
   que faltou. Só leia: não crie, pause nem altere anúncio.
3. **Concorrentes:** pelo menos 5 imobiliárias que atuam em Indaiatuba, sempre as
   mesmas, para dar para comparar mês a mês. Só o que é público.
4. **Mercado:** juros, crédito, preços e lançamentos na cidade.
5. **O que já foi decidido:** `python3 rotinas/central.py ver-plano AAAA-MM` mostra
   estratégias, gastos e planos. Ideia não aprovada não volta sem novidade.

## O que o plano tem

O nome entre parênteses é o campo na Central.

1. **O norte do mês** (`norte`): a prioridade e as 3 coisas que não podem deixar de
   acontecer. Escreva por último. Até 8 linhas.
2. **O que deu certo e o que não deu** (`funcionou`): os 5 melhores e os 5 piores
   posts, com link, número e a explicação provável. Separe por tipo: alguém da equipe
   falando, imóvel, bairro, notícia. Compare pela mediana, porque um post que estoura
   engana a média. Não misture Reels com carrossel.
3. **Mercado** (`mercado`): o que mudou e o que isso muda na conversa com o cliente.
   Todo número com fonte e data.
4. **Concorrentes** (`concorrentes`): o que fizeram, o que teve resposta, o que dá para
   aproveitar do nosso jeito e o que não vale copiar.
5. **Ideias de post** (`ideias`): de 12 a 20. Cada uma com tema, formato, primeira
   frase, quem aparece e o motivo, que precisa vir do item 2, 3 ou 4.
6. **Ações e quanto custam** (`acoes`): de 3 a 5, além dos posts. Para cada uma: passo a
   passo, custo, responsável, prazo e como saber se funcionou.
7. **O que mudar** (`mudancas`): parar, começar e continuar.
8. **Gravações do mês** (`gravacoes`): o que o filmmaker precisa captar em cada semana.
   Metas: 5 gravações e 4 Reels por semana, story todo dia, 2 vídeos no YouTube.

## Regras

- Não invente número, preço, citação ou concorrente. Se não achou, escreva "não
  consegui levantar" e o que falta para conseguir.
- Custo é cotação ou preço publicado, com a fonte. Estimativa sua vai escrita como
  estimativa, com a conta.
- Visualização não é venda. Sempre que der, mostre contatos recebidos e de onde vieram.
- Prefira fortalecer o que já é nosso: a equipe falando com o cliente, o ponto na
  Kennedy com o telão, o site, o Instagram e os corretores.
- Português claro, frases curtas, sem termo técnico.
- Os posts seguem as regras do [guia](MAC-MINI.md).

## Como entregar

```
python3 rotinas/central.py plano 2027-02 '{"secoes":{"norte":"..."},"status":"rascunho"}'
```

Pode gravar uma parte de cada vez: as outras continuam lá. Quando as oito estiverem
prontas, mande `"status":"pronto"`. O Breno vê na Central e aprova ou pede ajuste; o
pedido aparece em `ajuste`, no `ver-plano`.

Cada ação do item 6 que for nova vira também uma ideia, para ele aprovar com custo:

```
python3 rotinas/central.py ideia '{"titulo":"...","descricao":"...","custo_estimado":0}'
```

Se não souber o custo, não mande o campo. Zero quer dizer de graça.

Este repositório é público: não salve aqui o plano, números da empresa nem senha.

Se o Breno pedir ajuste, mude só o que ele pediu. Se faltar acesso a alguma coisa,
termine o resto e diga no norte do mês o que ficou de fora.
