#!/usr/bin/env python3
"""Mao do Mac Mini na Central de Conteudo. Le as decisoes do Breno e grava o
andamento. Nao existe comando para dar o OK dele: isso e so clique do Breno.

  central.py novidades                     o que ha para fazer agora
  central.py card ID                       card inteiro, em JSON
  central.py pode-agendar ID               sai com erro se nao tiver OK valido
  central.py novo-card JSON                material que chegou
  central.py atualizar ID JSON             grava campos do card
  central.py ajuste-feito ID               atendeu o pedido, volta para a fila
  central.py pedir JSON                    mensagem, relatorio ou gasto para OK
  central.py decisao-feita ID              executou o que foi decidido
  central.py cap JSON                      post ou avaliacao do CAP
  central.py registrar JSON                linha no Registro
  central.py ver-plano AAAA-MM             plano do mes, estrategias e gastos
  central.py plano AAAA-MM JSON            grava secoes do plano do mes
  central.py ideia JSON                    ideia de marketing, para o Breno avaliar

Os tres ultimos pedem o login do Mac Mini, nas variaveis CENTRAL_EMAIL e
CENTRAL_SENHA. Nao guarde a senha em arquivo do repositorio, que e publico.

JSON pode ser "-" para ler da entrada padrao. --ensaio mostra e nao grava.
"""
import datetime, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request, uuid

AQUI = os.path.dirname(os.path.abspath(__file__))
TZ = datetime.timezone(datetime.timedelta(hours=-3))  # Brasilia, sem horario de verao
CAMPOS = {'fase', 'autor', 'creditos', 'previa', 'regras', 'aviso_corretor', 'pub_titulo',
          'pub_descricao', 'pub_capa', 'pub_hora', 'areas', 'link', 'corretor', 'codigo', 'title'}
CONTEUDO = {'pub_titulo', 'pub_descricao', 'pub_capa', 'previa'}
FASES = ('entrada', 'producao', 'aguardando', 'agendado', 'publicado')
ENSAIO = False
SECOES = ('norte', 'funcionou', 'mercado', 'concorrentes', 'ideias', 'acoes', 'mudancas', 'gravacoes')
TOKEN = None


def para(msg):
    print('PAROU: ' + msg, file=sys.stderr)
    sys.exit(1)


def api(metodo, caminho, corpo=None, prefer='return=representation'):
    cfg = open(os.path.join(AQUI, '..', 'config.js'), encoding='utf-8').read()
    url = re.search(r"SUPABASE_URL\s*=\s*'([^']+)'", cfg).group(1)
    chave = re.search(r"SUPABASE_ANON_KEY\s*=\s*'([^']+)'", cfg).group(1)
    if caminho == 'LOGIN':
        caminho, metodo, base = 'token?grant_type=password', 'POST', '/auth/v1/'
    else:
        base = '/rest/v1/'
    if ENSAIO and metodo != 'GET' and base == '/rest/v1/':
        print('ENSAIO, nada gravado:', metodo, caminho, json.dumps(corpo, ensure_ascii=False))
        return [corpo]
    req = urllib.request.Request(url + base + caminho, method=metodo,
        data=None if corpo is None else json.dumps(corpo).encode(),
        headers={'apikey': chave, 'Authorization': 'Bearer ' + (TOKEN or chave),
                 'Content-Type': 'application/json', 'Prefer': prefer})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read() or b'[]')
    except urllib.error.HTTPError as e:
        para('a Central recusou (%s): %s' % (e.code, e.read().decode()[:300]))
    except urllib.error.URLError as e:
        para('sem conexao com a Central: %s' % e.reason)


def pega(tabela, ident):
    r = api('GET', tabela + '?select=*&id=eq.' + urllib.parse.quote(ident))
    return r[0] if r else para('nao achei %s em %s' % (ident, tabela))


# ---------- as mesmas regras de sistema.js ----------
def visto_agora(c):
    t = lambda k: (c.get(k) or '').strip()
    return {'titulo': t('pub_titulo'), 'legenda': t('pub_descricao'), 'capa': t('pub_capa'),
            'anexos': ','.join(sorted(a.get('id') or '' for a in c.get('anexos') or [])),
            'previa': ','.join(m.get('url') or '' for m in c.get('previa') or [])}


def ajustes_abertos(c):
    return [a for a in c.get('ajustes') or [] if a.get('gate') == 'pub' and not a.get('resolvidoEm')]


def estado_ok(c):
    a = (c.get('aprov') or {}).get('pub') or {}
    b = a.get('breno') or {}
    if a.get('recusa'):
        return 'recusado'
    if b.get('at') and b.get('via') == 'central':
        agora = visto_agora(c)
        return 'mudou' if any(v and v != agora.get(k) for k, v in (b.get('visto') or {}).items()) else 'aprovado'
    if ajustes_abertos(c):
        return 'ajuste'
    return 'antigo' if b.get('at') or a.get('legado') else 'pendente'


def momento(c):
    d = sorted(x['data'] for x in c.get('areas') or [] if re.fullmatch(r'\d{4}-\d\d-\d\d', x.get('data') or ''))
    if not d:
        return None
    h = (c.get('pub_hora') or '')[:5]
    return datetime.datetime.fromisoformat(d[0] + 'T' + (h if re.fullmatch(r'\d\d:\d\d', h) else '00:00')).replace(tzinfo=TZ)


def no_metricool(c):
    return 'metricool.com/planner' in (c.get('link') or '')


def motivo_para_nao_agendar(c):
    ok = estado_ok(c)
    if ok != 'aprovado':
        return {'recusado': 'o Breno recusou', 'mudou': 'o conteudo mudou depois do OK', 'ajuste': 'ha ajuste pedido',
                'antigo': 'o OK e antigo e nao foi dado na tela nova', 'pendente': 'o Breno ainda nao aprovou'}[ok]
    if not (c.get('pub_descricao') or '').strip():
        return 'a legenda nao esta no card'
    t = momento(c)
    if not t:
        return 'falta a data de publicacao'
    if t <= datetime.datetime.now(TZ):
        return 'a data marcada ja passou: escolha outra e avise o Breno'
    return ''


# ---------- comandos ----------
def novidades():
    cards = api('GET', 'cards?select=*&archived=eq.false')
    decs = api('GET', 'decisoes?select=*&status=neq.pendente')
    agora = datetime.datetime.now(TZ)
    out = {k: [] for k in ('agendar', 'conferir_no_metricool', 'ajustar', 'tirar_do_ar', 'avisar_sem_ok',
                           'recados', 'decisoes', 'problemas')}
    for c in cards:
        ok, t = estado_ok(c), momento(c)
        foi = c.get('fase') == 'publicado' or c.get('stage') == 4 or bool(t and t <= agora and no_metricool(c))
        i = {'id': c['id'], 'titulo': c['title'], 'corretor': c.get('corretor'),
             'quando': t.strftime('%d/%m/%Y %H:%M') if t else None, 'link': c.get('link') or ''}
        rec = [a.get('texto') for a in c.get('ajustes') or [] if not a.get('resolvidoEm') and a.get('gate') != 'pub']
        if rec:
            out['recados'].append(dict(i, recados=rec))
        if ok == 'recusado':
            if no_metricool(c) and not foi:
                out['tirar_do_ar'].append(dict(i, motivo=c['aprov']['pub']['recusa'].get('motivo') or ''))
        elif foi:
            continue
        elif ok == 'ajuste':
            out['ajustar'].append(dict(i, pedidos=[a.get('texto') for a in ajustes_abertos(c)]))
        elif ok == 'aprovado' and c.get('fase') != 'agendado':
            m = motivo_para_nao_agendar(c)
            if m:
                out['problemas'].append(dict(i, motivo=m))
            else:
                out['conferir_no_metricool' if no_metricool(c) else 'agendar'].append(i)
        elif ok != 'aprovado' and no_metricool(c):
            out['avisar_sem_ok'].append(dict(i, motivo=motivo_para_nao_agendar(c)))
    for d in decs:
        if not (d.get('dados') or {}).get('executado_em'):
            out['decisoes'].append({k: d.get(k) for k in ('id', 'tipo', 'titulo', 'texto', 'status', 'resposta', 'card_id', 'dados')})
    out['avisar_sem_ok'].sort(key=lambda i: datetime.datetime.strptime(i['quando'], '%d/%m/%Y %H:%M') if i['quando'] else datetime.datetime.max)
    print(json.dumps(out, ensure_ascii=False, indent=1))


def atualizar(ident, d):
    fora = set(d) - CAMPOS
    if fora:
        para('campo que a rotina nao pode gravar: ' + ', '.join(sorted(fora)))
    if 'fase' in d and d['fase'] not in FASES:
        para('fase desconhecida: %s' % d['fase'])
    c = pega('cards', ident)
    novo = dict(c, **d)
    if d.get('fase') == 'agendado':
        m = motivo_para_nao_agendar(novo)
        if m:
            para('nao pode ir para Agendado: ' + m)
        if not no_metricool(novo):
            para('grave junto o link do Metricool')
    if d.get('fase') == 'publicado' and not no_metricool(novo):
        para('sem link do Metricool nao da para dizer que publicou')
    if estado_ok(c) == 'aprovado' and estado_ok(novo) != 'aprovado':
        print('ATENCAO: isto muda o que o Breno aprovou, e o post volta para a fila dele.', file=sys.stderr)
    if not api('PATCH', 'cards?id=eq.' + ident, d):
        para('nada foi gravado')
    if not ENSAIO:
        print('gravado:', c['title'])


def ajuste_feito(ident):
    c = pega('cards', ident)
    if not ajustes_abertos(c):
        para('este card nao tem ajuste aberto')
    lista = [dict(a, resolvidoEm=int(time.time() * 1000)) if a.get('gate') == 'pub' and not a.get('resolvidoEm') else a
             for a in c['ajustes']]
    api('PATCH', 'cards?id=eq.' + ident, {'ajustes': lista, 'fase': 'aguardando'})
    print('voltou para a fila do Breno:', c['title'])


def novo_card(d):
    fora = set(d) - CAMPOS
    if fora or not d.get('title'):
        para('campo nao permitido: ' + ', '.join(sorted(fora)) if fora else 'falta o title')
    if d.get('fase', 'entrada') not in ('entrada', 'producao', 'aguardando'):
        para('card novo nao nasce agendado nem publicado')
    agora = datetime.datetime.now(TZ).isoformat()
    linha = dict({'fase': 'entrada', 'autor': 'mac-mini'}, **d, id=str(uuid.uuid4()), stage=3,
                 created_at=agora, agendado_at=agora, entregue_at=agora)
    print('criado:', api('POST', 'cards', linha)[0]['id'])


def insere(tabela, d, obrig, **fixo):
    falta = [k for k in obrig if not d.get(k)]
    if falta:
        para('falta: ' + ', '.join(falta))
    r = api('POST', tabela, dict(fixo, **d))
    print('gravado:', r[0].get('id', ''))


def entra():
    global TOKEN
    email, senha = os.environ.get('CENTRAL_EMAIL'), os.environ.get('CENTRAL_SENHA')
    if not email or not senha:
        para('faltam CENTRAL_EMAIL e CENTRAL_SENHA. Peca ao Breno o login do Mac Mini')
    TOKEN = api('POST', 'LOGIN', {'email': email, 'password': senha})['access_token']


def mes_valido(m):
    return m if re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', m) else para('o mes vai assim: 2027-02')


def ver_plano(m):
    entra()
    print(json.dumps({
        'plano': api('GET', 'planos?select=*&mes=eq.' + mes_valido(m)),
        'estrategias': api('GET', 'estrategias?select=*&order=criado_em'),
        'gastos_ate_o_mes': api('GET', 'orcamento?select=*&order=mes.desc&limit=200&mes=lte.' + m),
    }, ensure_ascii=False, indent=1))


def grava_plano(m, d):
    """Junta as secoes novas com as que ja existem. Aprovar e so do Breno."""
    fora = set(d) - {'secoes', 'link', 'status'}
    secoes = d.get('secoes') or {}
    ruins = [k for k in secoes if k not in SECOES]
    if fora or ruins:
        para('nao conheco: ' + ', '.join(sorted(fora) + ruins) + '. Secoes: ' + ', '.join(SECOES))
    if d.get('status', 'rascunho') not in ('rascunho', 'pronto'):
        para('o plano vai como rascunho ou pronto: quem aprova e o Breno')
    mes_valido(m)
    entra()
    atual = api('GET', 'planos?select=*&mes=eq.' + m)
    if atual and atual[0]['status'] == 'aprovado':
        para('esse plano o Breno ja aprovou')
    secoes = dict(atual[0]['secoes'] if atual else {}, **secoes)
    falta = [k for k in SECOES if not str(secoes.get(k) or '').strip()]
    if d.get('status') == 'pronto' and falta:
        para('para ficar pronto falta: ' + ', '.join(falta))
    corpo = dict(d, secoes=secoes)
    if atual:
        api('PATCH', 'planos?mes=eq.' + m, corpo)
    else:
        api('POST', 'planos', dict(corpo, mes=m, criado_por='mac-mini'))
    print('plano de', m, 'gravado.', 'Falta: ' + ', '.join(falta) if falta else 'Completo.')


def main():
    global ENSAIO
    args = [a for a in sys.argv[1:] if a != '--ensaio']
    ENSAIO = '--ensaio' in sys.argv
    if not args:
        print(__doc__)
        return
    cmd, resto = args[0], args[1:]
    if cmd != 'novidades' and not resto:
        para('falta o argumento de ' + cmd)

    def corpo(i):
        if len(resto) <= i:
            para('falta o JSON')
        try:
            d = json.loads(sys.stdin.read() if resto[i] == '-' else resto[i])
        except ValueError as e:
            para('JSON invalido: %s' % e)
        return d if isinstance(d, dict) else para('mande um objeto JSON')

    if cmd == 'novidades':
        novidades()
    elif cmd == 'card':
        print(json.dumps(pega('cards', resto[0]), ensure_ascii=False, indent=1))
    elif cmd == 'pode-agendar':
        m = motivo_para_nao_agendar(pega('cards', resto[0]))
        para(m) if m else print('pode agendar')
    elif cmd == 'atualizar':
        atualizar(resto[0], corpo(1))
    elif cmd == 'ajuste-feito':
        ajuste_feito(resto[0])
    elif cmd == 'novo-card':
        novo_card(corpo(0))
    elif cmd == 'pedir':
        d = corpo(0)
        if d.get('status', 'pendente') != 'pendente':
            para('pedido nasce pendente: quem decide e o Breno')
        insere('decisoes', d, ('tipo', 'titulo', 'texto'), criado_por='mac-mini')
    elif cmd == 'decisao-feita':
        d = pega('decisoes', resto[0])
        if d['status'] == 'pendente':
            para('o Breno ainda nao decidiu')
        api('PATCH', 'decisoes?id=eq.' + resto[0],
            {'dados': dict(d.get('dados') or {}, executado_em=datetime.datetime.now(TZ).isoformat())})
        print('feito:', d['titulo'])
    elif cmd == 'cap':
        d = corpo(0)
        if not d.get('externo_id'):
            para('falta externo_id, que evita contar duas vezes')
        if api('GET', 'cap_itens?select=id&externo_id=eq.' + urllib.parse.quote(d['externo_id'], safe='')):
            print('ja estava registrado')
            return
        insere('cap_itens', d, ('tipo', 'data', 'status'), criado_por='mac-mini')
    elif cmd == 'registrar':
        insere('registro', corpo(0), ('acao',), autor='mac-mini')
    elif cmd == 'ver-plano':
        ver_plano(resto[0])
    elif cmd == 'plano':
        grava_plano(resto[0], corpo(1))
    elif cmd == 'ideia':
        d = corpo(0)
        fora = set(d) - {'titulo', 'descricao', 'custo_estimado'}
        if fora:
            para('ideia so leva titulo, descricao e custo_estimado')
        entra()
        insere('estrategias', d, ('titulo', 'descricao'), criado_por='mac-mini')
    else:
        para('comando desconhecido: ' + cmd)


if __name__ == '__main__':
    main()
