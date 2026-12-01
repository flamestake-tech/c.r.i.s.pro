# -*- coding: utf-8 -*-
import json, re, sys
sys.path.insert(0, '/home/claude/tools')
from content_a import SKILLS, ORIGINS, COND
from content_b import CLASSES, COMMON, TRAILS, POWERS
from content_c import *

EL = {'CONHECIMENTO':'conhecimento','ENERGIA':'energia','MORTE':'morte','SANGUE':'sangue','MEDO':'medo'}
def fixname(n):
    n = n.replace('TecerIlusão','Tecer Ilusão')
    for w in [' De ',' Da ',' Do ',' As ',' Os ',' E ']:
        n = n.replace(w, w.lower())
    return n
def rituals(path, book):
    out = []
    for r in json.load(open(path)):
        name = fixname(r['name'])
        f = dict(r['f'])
        if name == 'Esfolar':
            f['Duração'] = 'instantânea'; f['Resistência'] = 'Reflexos parcial'
        if name == 'Amaldiçoar Arma':
            f = {'Execução':'padrão','Alcance':'toque','Alvo':'1 arma corpo a corpo ou pacote de munição','Duração':'cena'}
        enh = []
        seen = set()
        for kind, cost, txt in r['enh']:
            m = re.search(r'Requer (\d)º círculo( e afinidade)?', txt)
            key = (kind, cost)
            if key in seen: continue
            seen.add(key)
            enh.append({'k': kind, 'pe': cost, 'circ': int(m.group(1)) if m else None, 'af': bool(m and m.group(2))})
        d = r['d']
        dmg = None
        m = re.search(r'(\d+d\d+(?:\s*\+\s*\d+)?) pontos de dano(?: de| do tipo)? ?([A-Za-zÀ-ú]+)?', d)
        if m: dmg = {'dice': m.group(1).replace(' ', ''), 'type': (m.group(2) or '')}
        cure = None
        m = re.search(r'(?:cura|recupera) (\d+d\d+(?:\s*\+\s*\d+)?) (?:pontos de vida|PV)', d)
        if m: cure = m.group(1).replace(' ', '')
        OV={'Descarnar':{'dice':'6d8','type':'corte/Sangue'},'Invadir Mente':{'dice':'6d6','type':'Conhecimento'},'Tentáculos de Lodo':{'dice':'4d6','type':'impacto/Morte'},'Deflagração de Energia':{'dice':'3d10*10','type':'Energia'},'Vomitar Pestes':{'dice':'5d12','type':'Sangue'}}
        if name in OV: dmg=OV[name]
        if name in ('Fedor Pútrido','Tremeluzir','Milagre Ionizante','Chamas do Caos'): dmg=None
        els = [EL[e] for e in r['el']]
        rid = re.sub(r'[^a-z0-9]+', '_', name.lower().translate(str.maketrans('áàâãéêíóôõúçÁÂÉÍÓÚ', 'aaaaeeiooouCAAEIOU'.lower()))).strip('_')
        out.append({'id': rid, 'name': name, 'book': book, 'el': els, 'circ': r['c'],
            'exec': f.get('Execução', ''), 'range': f.get('Alcance', ''),
            'target': f.get('Alvo') or f.get('Alvos') or f.get('Área') or f.get('Efeito') or '',
            'targetKind': 'Alvo' if (f.get('Alvo') or f.get('Alvos')) else ('Área' if f.get('Área') else ('Efeito' if f.get('Efeito') else 'Alvo')),
            'dur': f.get('Duração', ''), 'res': f.get('Resistência', ''),
            'sum': RIT_SUM.get(name, ''), 'enh': enh, 'dmg': dmg, 'cure': cure})
    return out

R = rituals('/home/claude/src/rit_base.json', 'base') + rituals('/home/claude/src/rit_sah.json', 'sah')
missing = [r['name'] for r in R if not r['sum']]
if missing: print('SEM RESUMO:', missing)

data = {
 'version': '1.0.0',
 'skills': [dict(id=a, name=b, attr=c, trainedOnly=d, carga=e, kit=f) for a,b,c,d,e,f in SKILLS],
 'origins': [dict(id=a, name=b, book=c, skills=d, power=e, desc=f, fx=g) for a,b,c,d,e,f,g in ORIGINS],
 'conditions': [dict(id=a, name=b, desc=c, kind=d, fx=e) for a,b,c,d,e in COND],
 'classes': {k: dict(v, abilities=[dict(nex=n, name=a, desc=b) for n,a,b in v['abilities']]) for k,v in CLASSES.items()},
 'common': [dict(nex=n, name=a, desc=b) for n,a,b in COMMON],
 'trails': [dict(id=a, cls=b, name=c, book=d, special=e, abilities=[dict(nex=n, name=x, desc=y, fx=z) for n,x,y,z in f]) for a,b,c,d,e,f in TRAILS],
 'powers': [dict(id=a, type=b, name=c, book=d, req=e, desc=f, fx=g) for a,b,c,d,e,f,g in POWERS],
 'rituals': R,
 'weapons': [dict(id=a,name=b,book=c,prof=d,kind=e,grip=f,cat=g,dmg=h,threat=i,mult=j,range=k,dtype=l,spaces=m,ammo=n) for a,b,c,d,e,f,g,h,i,j,k,l,m,n in WEAPONS],
 'weaponMods': [dict(id=a,name=b,for_=c,desc=d,fx=e) for a,b,c,d,e in WEAPON_MODS],
 'armor': [dict(id=a,name=b,book=c,type=d,cat=e,def_=f,spaces=g,pen=h,desc=i) for a,b,c,d,e,f,g,h,i in ARMOR],
 'armorMods': [dict(id=a,name=b,desc=c,fx=d) for a,b,c,d in ARMOR_MODS],
 'gear': [dict(id=a,name=b,book=c,cat=d,spaces=e,group=f,desc=g) for a,b,c,d,e,f,g in GEAR],
 'paranormalItems': [dict(id=a,name=b,book=c,cat=d,spaces=e,desc=f) for a,b,c,d,e,f in PARANORMAL_ITEMS],
 'curses': [dict(id=a,name=b,on=c,el=d) for a,b,c,d in CURSES],
 'cursedItems': [dict(id=a,name=b,el=c,cat=d,spaces=e,book='sah') for a,b,c,d,e in CURSED_ITEMS],
 'patentes': [dict(pp=a,name=b,credit=c,limits=d) for a,b,c,d in PATENTES],
 'optional': [dict(id=a,name=b,book=c,page=d,desc=e) for a,b,c,d,e in OPTIONAL],
}
js = '/* Conteúdo de regras: Ordem Paranormal RPG v1.2 + Sobrevivendo ao Horror.\n   Valores mecânicos conferidos nos livros; descrições são resumos próprios — consulte o livro para o texto completo. */\n'
js += '(function(g){g.OP_DATA=' + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + ';})(typeof globalThis!=="undefined"?globalThis:this);\n'
open('/home/claude/app/js/data.js', 'w').write(js)
print('rituais', len(R), 'origens', len(ORIGINS), 'poderes', len(POWERS), 'trilhas', len(TRAILS), 'bytes', len(js))
