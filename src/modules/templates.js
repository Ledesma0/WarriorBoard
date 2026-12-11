// ---------- TEMPLATES PRONTOS, TEMPLATES DO USUÁRIO & QUADRO DE BOAS-VINDAS ----------
const WB_CUSTOM_TPL_LS_KEY = 'wb_custom_templates_v1';

let wbSelectedTpl = { kind: 'builtin', id: 'blank', filename: '', name: '' };
let wbCustomTemplatesCache = [];
let wbDashInputAutoManaged = true;

function getDefaultNewBoardPrefs() {
  const mode = (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && ['none', 'dots', 'grid'].includes(wbColorPrefs.defaultBoardBgMode))
    ? wbColorPrefs.defaultBoardBgMode
    : 'dots';
  const col = (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && /^#[0-9a-fA-F]{6}$/.test(wbColorPrefs.defaultBoardBgColor || ''))
    ? wbColorPrefs.defaultBoardBgColor
    : '#000000';
  return { bgMode: mode, bgColor: col };
}

function getBuiltinTemplatesMeta() {
  const en = getWbLang() === 'en';
  return [
    {
      id: 'blank',
      icon: '📄',
      accent: '#71717a',
      name: en ? 'Blank Board' : 'Em Branco',
      desc: en ? 'Clean infinite canvas with your default grid' : 'Tela limpa com seu fundo e grade padrão',
      suggestedTitle: ''
    },
    {
      id: 'weekly',
      icon: '📅',
      accent: '#38bdf8',
      name: en ? 'Weekly Planner' : 'Planejamento Semanal',
      desc: en ? 'Mon–Fri columns, weekend, priorities & notes' : 'Seg–Sex, fim de semana, prioridades e notas',
      suggestedTitle: en ? 'Weekly Plan' : 'Planejamento Semanal'
    },
    {
      id: 'project',
      icon: '🚀',
      accent: '#a855f7',
      name: en ? 'Project Management' : 'Gestão de Projeto',
      desc: en ? 'Ready Kanban board + Sprint checklist & scope' : 'Kanban completo + Checklist da Sprint e metas',
      suggestedTitle: en ? 'Project Sprint' : 'Gestão de Projeto'
    },
    {
      id: 'study',
      icon: '🧠',
      accent: '#2dd4bf',
      name: en ? 'Study Map' : 'Mapa de Estudos',
      desc: en ? 'Central topic connected to subtopics & review' : 'Tema central conectado a subtópicos e revisão',
      suggestedTitle: en ? 'Study Map' : 'Mapa de Estudos'
    },
    {
      id: 'gdd',
      icon: '🎮',
      accent: '#f97316',
      name: en ? 'Game Design (GDD)' : 'GDD de Jogo',
      desc: en ? 'Core loop, mechanics, art/audio, table & roadmap' : 'Core loop, mecânicas, arte, tabela e roadmap',
      suggestedTitle: en ? 'Game Design Doc' : 'GDD de Jogo'
    },
    {
      id: 'finance',
      icon: '💰',
      accent: '#4ade80',
      name: en ? 'Financial Tracker' : 'Tabela Financeira',
      desc: en ? 'Monthly budget table with auto-sum & goals' : 'Tabela mensal com soma automática e metas',
      suggestedTitle: en ? 'Monthly Finances' : 'Controle Financeiro'
    }
  ];
}

function fitTemplateObjectsInPlace(targetObjs) {
  if (!Array.isArray(targetObjs) || !targetObjs.length) return;
  const prevObjs = objs;
  try {
    objs = targetObjs;
    targetObjs.forEach(o => {
      if (!o || typeof o !== 'object') return;
      if (o.type === 'text' && typeof fitText === 'function') fitText(o);
      else if (o.type === 'note' && typeof fitNote === 'function') fitNote(o);
      else if (o.type === 'checklist' && typeof fitChecklist === 'function') fitChecklist(o);
      else if (o.type === 'table') {
        if (typeof ensureTableMetrics === 'function') ensureTableMetrics(o);
        if (typeof recalcTableRules === 'function') recalcTableRules(o);
        if (typeof fitTableToText === 'function') fitTableToText(o);
      } else if (o.type === 'kanban' && typeof normalizeKanbanObj === 'function') {
        normalizeKanbanObj(o);
      }
    });
  } catch (_) {
  } finally {
    objs = prevObjs;
  }
}

function wrapBoardTemplateData(boardTitle, objsList, opts = {}) {
  const def = getDefaultNewBoardPrefs();
  const bgModeVal = opts.bgMode || def.bgMode;
  const bgColorVal = opts.bgColor || def.bgColor;
  fitTemplateObjectsInPlace(objsList);
  return {
    version: 3,
    activeBoardId: 1,
    boards: [
      {
        id: 1,
        name: boardTitle || (getWbLang() === 'en' ? 'Board 1' : 'Quadro 1'),
        objs: objsList,
        cam: { x: 0, y: 0, z: 1 },
        bgMode: bgModeVal,
        bgColor: bgColorVal,
        ...(opts.autoFit ? { autoFitOnLoad: true } : {})
      }
    ],
    customColors: [],
    defaultCurved: true,
    darkMigrated: true
  };
}

function buildBuiltinTemplateObjects(tplId) {
  const en = getWbLang() === 'en';
  let idc = 100;
  const nid = () => ++idc;

  if (tplId === 'weekly') {
    const days = en
      ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Weekend']
      : ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Fim de Semana'];
    const cols = ['#38bdf8', '#60a5fa', '#818cf8', '#a78bfa', '#c084fc', '#4ade80'];
    const starter = en
      ? ['[ ] Main deliverable\n[ ] Team sync', '[ ] Deep work block\n[ ] Review tasks', '[ ] Mid-week check\n[ ] Follow-ups', '[ ] Testing & polish\n[ ] Documentation', '[ ] Weekly wrap-up\n[ ] Plan next week', 'Rest, reading & personal ideas']
      : ['[ ] Entrega principal\n[ ] Alinhamento', '[ ] Bloco de foco\n[ ] Revisar pendências', '[ ] Checagem da semana\n[ ] Retornos', '[ ] Testes e ajustes\n[ ] Documentar', '[ ] Fechamento semanal\n[ ] Planejar próx. semana', 'Descanso, leitura e ideias pessoais'];
    const out = [
      {
        id: nid(), type: 'text', x: 60, y: 20, w: 460, h: 46,
        c: '#ffffff', fs: 30, bold: true,
        t: en ? '📅 Weekly Planner' : '📅 Planejamento Semanal'
      }
    ];
    days.forEach((dName, idx) => {
      const fx = 60 + idx * 255, fy = 110;
      out.push({
        id: nid(), type: 'frame', x: fx, y: fy, w: 235, h: 420,
        c: cols[idx], fillMode: 'soft', s: 2, fs: 16, t: dName
      });
      out.push({
        id: nid(), type: 'note', x: fx + 16, y: fy + 24, w: 203, h: 120, manualW: true,
        c: idx === 5 ? '#bbf7d0' : '#fef08a', bc: cols[idx], s: 2, fs: 15,
        t: starter[idx]
      });
    });
    out.push({
      id: nid(), type: 'checklist', x: 60, y: 565, w: 490, h: 210,
      c: '#38bdf8', bg: '#181824', hc: '#0f2942', s: 2, fs: 15,
      title: en ? '🎯 Top Weekly Priorities' : '🎯 Prioridades da Semana',
      items: [
        { t: en ? 'Define the #1 goal of the week' : 'Definir a meta #1 da semana', done: true },
        { t: en ? 'Complete high-impact tasks first' : 'Concluir tarefas de maior impacto primeiro', done: false },
        { t: en ? 'Review pending items on Friday' : 'Revisar pendências na sexta-feira', done: false }
      ]
    });
    out.push({
      id: nid(), type: 'note', x: 580, y: 565, w: 360, h: 160, manualW: true,
      c: '#1e293b', tc: '#f8fafc', bc: '#60a5fa', s: 2, fs: 16,
      t: en
        ? '💡 Quick Notes & Reminders\n• Drag post-its across days as plans evolve.\n• Press Ctrl+E to export your week as PNG/PDF.'
        : '💡 Notas Rápidas & Lembretes\n• Arraste post-its entre os dias conforme avançar.\n• Use Ctrl+E para exportar a semana em PNG/PDF.'
    });
    return out;
  }

  if (tplId === 'project') {
    const fScopeId = nid();
    const chkId = nid();
    const kbId = nid();
    return [
      {
        id: nid(), type: 'text', x: 60, y: 20, w: 520, h: 46,
        c: '#ffffff', fs: 30, bold: true,
        t: en ? '🚀 Project Management Hub' : '🚀 Hub de Gestão de Projeto'
      },
      {
        id: fScopeId, type: 'frame', x: 60, y: 105, w: 390, h: 250,
        c: '#a855f7', fillMode: 'soft', s: 2, fs: 16,
        t: en ? '📌 Vision & Key Links' : '📌 Escopo & Links Úteis'
      },
      {
        id: nid(), type: 'note', x: 82, y: 130, w: 346, h: 195, manualW: true,
        c: '#231730', tc: '#f5f3ff', bc: '#a855f7', s: 2, fs: 15,
        t: en
          ? 'Objective:\nDeliver v1.0 on schedule with clean UX.\n\nStakeholders / Docs:\nhttps://example.com/specs'
          : 'Objetivo:\nEntregar a versão 1.0 no prazo com UX limpa.\n\nReferências / Docs:\nhttps://exemplo.com/escopo'
      },
      {
        id: chkId, type: 'checklist', x: 60, y: 390, w: 390, h: 255,
        c: '#38bdf8', bg: '#161822', hc: '#1e293b', s: 2, fs: 15,
        title: en ? '✅ Sprint Milestones' : '✅ Checklist da Sprint',
        items: [
          { t: en ? 'Lock scope & acceptance criteria' : 'Fechar escopo e critérios de aceite', done: true },
          { t: en ? 'Implement core features' : 'Implementar funcionalidades principais', done: false },
          { t: en ? 'QA validation & bug fixes' : 'Validação de QA e correção de bugs', done: false },
          { t: en ? 'Prepare release notes' : 'Preparar notas de lançamento', done: false }
        ]
      },
      {
        id: kbId, type: 'kanban',
        x: 500, y: 105, w: 1000, h: 540,
        name: en ? 'Sprint Board' : 'Quadro da Sprint',
        bgColor: '#1e1e26', barColor: '#15151c', borderColor: '#6366f1',
        kbMinimized: false, kbClosed: false, locked: false,
        cols: [
          {
            id: 'kcol_1', title: 'Backlog', headerColor: '#3f3f46', bodyColor: '#27272f',
            cards: [
              { id: 'kcd_1', title: en ? 'User onboarding flow' : 'Fluxo de boas-vindas do usuário', desc: '', color: '#18181f', done: false, tags: [{ text: 'UX', color: '#a855f7' }], checklist: [] },
              { id: 'kcd_2', title: en ? 'Export PDF report' : 'Exportação de relatório em PDF', desc: '', color: '#18181f', done: false, tags: [{ text: 'Feature', color: '#3b82f6' }], checklist: [] }
            ]
          },
          {
            id: 'kcol_2', title: en ? 'In Progress' : 'Em Progresso', headerColor: '#1d4ed8', bodyColor: '#172554',
            cards: [
              {
                id: 'kcd_3', title: en ? 'Core dashboard layout' : 'Estrutura principal do painel', desc: en ? 'Responsive cards + search' : 'Cards rápidos + busca',
                color: '#0f172a', done: false, tags: [{ text: en ? 'Priority' : 'Alta', color: '#f97316' }],
                checklist: [
                  { text: en ? 'Header & filters' : 'Topo e busca', done: true },
                  { text: en ? 'Grid interactions' : 'Ações nos cards', done: false }
                ]
              }
            ]
          },
          {
            id: 'kcol_3', title: en ? 'Review / QA' : 'Revisão / QA', headerColor: '#7c2d12', bodyColor: '#3b1810',
            cards: [
              { id: 'kcd_4', title: en ? 'Performance optimization' : 'Otimização de performance', desc: '', color: '#1f1412', done: false, tags: [{ text: 'QA', color: '#eab308' }], checklist: [] }
            ]
          },
          {
            id: 'kcol_4', title: en ? 'Done' : 'Concluído', headerColor: '#14532d', bodyColor: '#0f291e',
            cards: [
              { id: 'kcd_5', title: en ? 'Initial architecture setup' : 'Arquitetura inicial configurada', desc: '', color: '#0a1c14', done: true, tags: [{ text: 'OK', color: '#22c55e' }], checklist: [] }
            ]
          }
        ]
      },
      {
        id: nid(), type: 'arrow',
        a: { id: fScopeId, side: 'bottom' }, b: { id: chkId, side: 'top' },
        c: '#a855f7', s: 3, curved: true, heads: 'end'
      }
    ];
  }

  if (tplId === 'study') {
    const centerId = nid();
    const f1 = nid(), f2 = nid(), f3 = nid(), f4 = nid();
    return [
      {
        id: centerId, type: 'oval', x: 520, y: 290, w: 290, h: 115,
        c: '#2dd4bf', tc: '#ffffff', fillMode: 'soft', s: 3, fs: 22, bold: true, align: 'center',
        t: en ? '🧠 MAIN TOPIC\n(Double-click to edit)' : '🧠 TEMA CENTRAL\n(Duplo clique p/ editar)'
      },
      {
        id: f1, type: 'frame', x: 80, y: 70, w: 330, h: 210,
        c: '#38bdf8', fillMode: 'soft', s: 2, fs: 16,
        t: en ? '1. Core Concepts' : '1. Conceitos-Chave'
      },
      {
        id: nid(), type: 'note', x: 100, y: 96, w: 290, h: 160, manualW: true,
        c: '#0f2942', tc: '#e0f2fe', bc: '#38bdf8', s: 2, fs: 15,
        t: en ? '• Definition & context\n• Main principles\n• Why does this matter?' : '• Definição e contexto\n• Princípios fundamentais\n• Onde isso é aplicado?'
      },
      {
        id: f2, type: 'frame', x: 920, y: 70, w: 330, h: 210,
        c: '#c084fc', fillMode: 'soft', s: 2, fs: 16,
        t: en ? '2. Summary & Formulas' : '2. Resumo & Fórmulas'
      },
      {
        id: nid(), type: 'note', x: 940, y: 96, w: 290, h: 160, manualW: true,
        c: '#27173a', tc: '#f3e8ff', bc: '#c084fc', s: 2, fs: 15,
        t: en ? '• Key rules / equations\n• Mental shortcuts\n• Common pitfalls' : '• Regras / fórmulas principais\n• Macetes de memorização\n• Pegadinhas comuns'
      },
      {
        id: f3, type: 'frame', x: 80, y: 420, w: 330, h: 210,
        c: '#facc15', fillMode: 'soft', s: 2, fs: 16,
        t: en ? '3. Practice & Examples' : '3. Exercícios & Exemplos'
      },
      {
        id: nid(), type: 'note', x: 100, y: 446, w: 290, h: 160, manualW: true,
        c: '#fef08a', tc: '#18181b', bc: '#eab308', s: 2, fs: 15,
        t: en ? 'Example 1:\nStep-by-step resolution...\n\nPaste screenshots with Ctrl+V!' : 'Exemplo prático 1:\nPasso a passo da resolução...\n\nCole prints de questões com Ctrl+V!'
      },
      {
        id: f4, type: 'checklist', x: 920, y: 420, w: 330, h: 215,
        c: '#4ade80', bg: '#12241c', hc: '#14532d', s: 2, fs: 15,
        title: en ? '4. Spaced Review' : '4. Checklist de Revisão',
        items: [
          { t: en ? 'Read & highlight theory' : 'Ler teoria e resumir tópicos', done: true },
          { t: en ? 'Solve 10 practice questions' : 'Resolver 10 exercícios práticos', done: false },
          { t: en ? '24h active recall review' : 'Revisão ativa em 24h', done: false },
          { t: en ? '7-day consolidation' : 'Revisão de 7 dias', done: false }
        ]
      },
      { id: nid(), type: 'arrow', a: { id: centerId, side: 'left' },  b: { id: f1, side: 'right' }, c: '#38bdf8', s: 3, curved: true, heads: 'end' },
      { id: nid(), type: 'arrow', a: { id: centerId, side: 'right' }, b: { id: f2, side: 'left' },  c: '#c084fc', s: 3, curved: true, heads: 'end' },
      { id: nid(), type: 'arrow', a: { id: centerId, side: 'left' },  b: { id: f3, side: 'right' }, c: '#facc15', s: 3, curved: true, heads: 'end' },
      { id: nid(), type: 'arrow', a: { id: centerId, side: 'right' }, b: { id: f4, side: 'left' },  c: '#4ade80', s: 3, curved: true, heads: 'end' }
    ];
  }

  if (tplId === 'gdd') {
    const loop1 = nid(), loop2 = nid(), loop3 = nid();
    return [
      {
        id: nid(), type: 'text', x: 60, y: 18, w: 580, h: 46,
        c: '#ffffff', fs: 30, bold: true,
        t: en ? '🎮 Game Design Document (GDD)' : '🎮 Documento de Game Design (GDD)'
      },
      {
        id: nid(), type: 'frame', x: 60, y: 95, w: 720, h: 220,
        c: '#f97316', fillMode: 'soft', s: 2, fs: 16,
        t: en ? '🔄 Core Gameplay Loop' : '🔄 Core Loop do Jogo'
      },
      {
        id: loop1, type: 'rect', x: 95, y: 155, w: 185, h: 95,
        c: '#38bdf8', tc: '#ffffff', fillMode: 'soft', s: 2.5, fs: 17, bold: true, align: 'center',
        t: en ? '1. Explore\nWorld & Secrets' : '1. Explorar\nMapa & Segredos'
      },
      {
        id: loop2, type: 'rect', x: 330, y: 155, w: 185, h: 95,
        c: '#f97316', tc: '#ffffff', fillMode: 'soft', s: 2.5, fs: 17, bold: true, align: 'center',
        t: en ? '2. Challenge\nCombat / Puzzles' : '2. Desafio\nCombate / Puzzles'
      },
      {
        id: loop3, type: 'rect', x: 565, y: 155, w: 185, h: 95,
        c: '#4ade80', tc: '#ffffff', fillMode: 'soft', s: 2.5, fs: 17, bold: true, align: 'center',
        t: en ? '3. Upgrade\nSkills & Gear' : '3. Evoluir\nSkills & Loot'
      },
      { id: nid(), type: 'arrow', a: { id: loop1, side: 'right' }, b: { id: loop2, side: 'left' }, c: '#fb923c', s: 3, curved: true, heads: 'end' },
      { id: nid(), type: 'arrow', a: { id: loop2, side: 'right' }, b: { id: loop3, side: 'left' }, c: '#4ade80', s: 3, curved: true, heads: 'end' },
      { id: nid(), type: 'arrow', a: { id: loop3, side: 'bottom' }, b: { id: loop1, side: 'bottom' }, c: '#38bdf8', s: 2.5, curved: true, heads: 'end' },

      {
        id: nid(), type: 'frame', x: 810, y: 95, w: 430, h: 220,
        c: '#c084fc', fillMode: 'soft', s: 2, fs: 16,
        t: en ? '🎨 Pillars, Art & Audio' : '🎨 Pilares, Arte & Áudio'
      },
      {
        id: nid(), type: 'note', x: 830, y: 122, w: 390, h: 172, manualW: true,
        c: '#241634', tc: '#f5f3ff', bc: '#c084fc', s: 2, fs: 15,
        t: en
          ? '• Genre / Camera: Action Roguelite 2D\n• Visual Style: High-contrast pixel art\n• Audio Mood: Dynamic synth + punchy SFX\n• Target Platform: PC (Steam)'
          : '• Gênero / Câmera: Action Roguelite 2D\n• Direção de Arte: Pixel art de alto contraste\n• Áudio / Trilha: Synth dinâmico + SFX fortes\n• Plataforma-alvo: PC (Steam)'
      },
      {
        id: nid(), type: 'table', x: 60, y: 355, w: 720, h: 230,
        rows: 4, cols: 4, c: '#f97316', bg: '#181822',
        rowColors: { 0: '#431407' }, fs: 15, s: 2, colRatios: [0.28, 0.22, 0.22, 0.28],
        cells: en
          ? [
              ['Archetype / Enemy', 'HP', 'Speed', 'Special Mechanic'],
              ['Vanguard Knight', '180', 'Medium', 'Parry & Shield Bash'],
              ['Shadow Ranger', '110', 'Fast', 'Dash + Piercing Shot'],
              ['Arcane Boss', '650', 'Slow', 'Area Teleport + Summons']
            ]
          : [
              ['Classe / Inimigo', 'HP', 'Velocidade', 'Mecânica Especial'],
              ['Guerreiro Vanguarda', '180', 'Média', 'Parry + Escudada'],
              ['Caçador das Sombras', '110', 'Rápida', 'Dash + Flecha Perfurante'],
              ['Chefe Arcano', '650', 'Lenta', 'Teleporte + Invocações']
            ]
      },
      {
        id: nid(), type: 'checklist', x: 810, y: 355, w: 430, h: 240,
        c: '#4ade80', bg: '#141f1a', hc: '#14532d', s: 2, fs: 15,
        title: en ? '🗺 Production Milestones' : '🗺 Roadmap de Produção',
        items: [
          { t: en ? 'Playable movement & combat prototype' : 'Protótipo jogável de movimento e combate', done: true },
          { t: en ? 'Vertical Slice (1 biome + 1 boss)' : 'Vertical Slice (1 bioma + 1 chefe)', done: false },
          { t: en ? 'Steam page + trailer + demo' : 'Página na Steam + trailer + demo', done: false },
          { t: en ? 'Balancing, localization & launch' : 'Balanceamento, tradução e lançamento', done: false }
        ]
      }
    ];
  }

  if (tplId === 'finance') {
    return [
      {
        id: nid(), type: 'text', x: 60, y: 20, w: 540, h: 46,
        c: '#ffffff', fs: 30, bold: true,
        t: en ? '💰 Monthly Financial Tracker' : '💰 Controle Financeiro Mensal'
      },
      {
        id: nid(), type: 'table', x: 60, y: 95, w: 720, h: 310,
        rows: 6, cols: 4, c: '#4ade80', bg: '#141c18',
        rowColors: { 0: '#14532d', 5: '#0f291e' }, fs: 15, s: 2,
        colRatios: [0.34, 0.24, 0.22, 0.20],
        cells: en
          ? [
              ['Expense / Item', 'Category', 'Amount ($)', 'Status'],
              ['Housing / Rent', 'Fixed', '1800', 'Paid'],
              ['Internet, Power & Cloud', 'Fixed', '320', 'Paid'],
              ['Groceries & Market', 'Variable', '650', 'Planned'],
              ['Software & Subscriptions', 'Tools', '140', 'Paid'],
              ['MONTHLY TOTAL', 'Auto-Sum →', '2910', '—']
            ]
          : [
              ['Despesa / Item', 'Categoria', 'Valor (R$)', 'Status'],
              ['Moradia / Aluguel', 'Fixa', '1800', 'Pago'],
              ['Luz, Internet & Serviços', 'Fixa', '320', 'Pago'],
              ['Mercado & Alimentação', 'Variável', '650', 'Previsto'],
              ['Assinaturas & Ferramentas', 'Trabalho', '140', 'Pago'],
              ['TOTAL DO MÊS', 'Soma Automática →', '2910', '—']
            ],
        calcRules: [
          { id: 'fin_sum_1', op: 'sum', srcType: 'col', col: 2, skipHdr: true, targetMode: 'cell', tr: 5, tc: 2, lastResult: '2910' }
        ]
      },
      {
        id: nid(), type: 'note', x: 820, y: 95, w: 360, h: 150, manualW: true,
        c: '#0f2942', tc: '#e0f2fe', bc: '#38bdf8', s: 2, fs: 16,
        t: en
          ? '📈 Monthly Income Sources\n• Main Revenue: $ 4,500\n• Freelance / Extra: $ 800\n\nTip: Select the table and click "🧮 Calc" to add custom formulas!'
          : '📈 Entradas / Receitas do Mês\n• Receita Principal: R$ 4.500\n• Projetos Extras: R$ 800\n\nDica: Selecione a tabela e clique em "🧮 Cálculos" para criar novas somas!'
      },
      {
        id: nid(), type: 'checklist', x: 820, y: 270, w: 360, h: 205,
        c: '#facc15', bg: '#1f1d14', hc: '#422006', s: 2, fs: 15,
        title: en ? '🎯 Financial Goals' : '🎯 Metas & Fechamento',
        items: [
          { t: en ? 'Pay fixed bills before the 10th' : 'Quitar contas fixas até o dia 10', done: true },
          { t: en ? 'Transfer 20% to emergency reserve' : 'Separar 20% para reserva / investimento', done: false },
          { t: en ? 'Review subscriptions at month-end' : 'Revisar assinaturas no fim do mês', done: false }
        ]
      }
    ];
  }

  return [];
}

function buildWelcomeBoardData() {
  const en = getWbLang() === 'en';
  let idc = 200;
  const nid = () => ++idc;
  const nIdea = nid(), nStruct = nid(), nShip = nid();

  const objsList = [
    {
      id: nid(), type: 'text', x: 60, y: 15, w: 680, h: 50,
      c: '#ffffff', fs: 32, bold: true,
      t: en ? '✨ Welcome to WarriorBoard!' : '✨ Bem-vindo ao WarriorBoard!'
    },
    {
      id: nid(), type: 'text', x: 62, y: 64, w: 760, h: 30,
      c: '#93c5fd', fs: 17, bold: false,
      t: en
        ? 'Your fast infinite whiteboard for projects, study maps, GDDs, tables, and Kanban workflows.'
        : 'Seu quadro infinito de alta performance para projetos, estudos, GDDs, tabelas e fluxos em Kanban.'
    },
    {
      id: nid(), type: 'frame', x: 60, y: 125, w: 430, h: 495,
      c: '#38bdf8', fillMode: 'soft', s: 2, fs: 16,
      t: en ? '⚡ Quick Start & Shortcuts' : '⚡ Primeiros Passos & Atalhos'
    },
    {
      id: nid(), type: 'checklist', x: 82, y: 152, w: 386, h: 255,
      c: '#38bdf8', bg: '#141926', hc: '#0f2942', s: 2, fs: 15,
      title: en ? 'Try these in 30 seconds:' : 'Experimente em 30 segundos:',
      items: [
        { t: en ? 'Pan with Space + Drag or Middle Mouse' : 'Arraste a tela com Espaço ou Botão do Meio', done: true },
        { t: en ? 'Zoom smoothly with the Mouse Wheel' : 'Dê Zoom suave com a rodinha do mouse', done: false },
        { t: en ? 'Double-click any item to edit rich text' : 'Dê duplo clique em qualquer item para editar', done: false },
        { t: en ? 'Press F1 (or ?) to view all shortcuts' : 'Aperte F1 (ou ?) para ver todos os atalhos', done: false },
        { t: en ? 'Export crisp PNG / PDF with Ctrl + E' : 'Exporte em PNG / PDF de alta definição (Ctrl+E)', done: false }
      ]
    },
    {
      id: nid(), type: 'note', x: 82, y: 435, w: 386, h: 158, manualW: true,
      c: '#fef08a', tc: '#18181b', bc: '#eab308', s: 2, fs: 15,
      t: en
        ? '⚙ Customize Everything!\nOpen Settings (Ctrl + ,) to customize favorite colors, default Kanban columns, toolbar folders, and Trackpad mode.'
        : '⚙ Deixe com a sua cara!\nAbra as Configurações (Ctrl + ,) para ajustar cores favoritas, colunas padrão do Kanban, pastas da barra e Modo Trackpad.'
    },

    // Fluxo conectado no centro
    {
      id: nIdea, type: 'oval', x: 540, y: 135, w: 205, h: 78,
      c: '#a855f7', tc: '#ffffff', fillMode: 'soft', s: 2.5, fs: 17, bold: true, align: 'center',
      t: en ? '💡 1. Capture Ideas' : '💡 1. Capturar Ideias'
    },
    {
      id: nStruct, type: 'rect', x: 795, y: 135, w: 215, h: 78,
      c: '#38bdf8', tc: '#ffffff', fillMode: 'soft', s: 2.5, fs: 17, bold: true, align: 'center',
      t: en ? '⊞ 2. Group in Frames' : '⊞ 2. Organizar em Frames'
    },
    {
      id: nShip, type: 'rect', x: 1060, y: 135, w: 215, h: 78,
      c: '#4ade80', tc: '#ffffff', fillMode: 'soft', s: 2.5, fs: 17, bold: true, align: 'center',
      t: en ? '🚀 3. Ship with Kanban' : '🚀 3. Executar no Kanban'
    },
    { id: nid(), type: 'arrow', a: { id: nIdea, side: 'right' }, b: { id: nStruct, side: 'left' }, c: '#c084fc', s: 3, curved: true, heads: 'end' },
    { id: nid(), type: 'arrow', a: { id: nStruct, side: 'right' }, b: { id: nShip, side: 'left' }, c: '#4ade80', s: 3, curved: true, heads: 'end' },

    // Kanban demonstrativo
    {
      id: nid(), type: 'kanban',
      x: 540, y: 245, w: 740, h: 375,
      name: en ? 'Sample Kanban' : 'Kanban Interativo',
      bgColor: '#1f1f28', barColor: '#15151d', borderColor: '#6366f1',
      kbMinimized: false, kbClosed: false, locked: false,
      cols: [
        {
          id: 'wk_c1', title: en ? 'Ideas' : 'Ideias', headerColor: '#3f3f46', bodyColor: '#272730',
          cards: [
            { id: 'wk_cd1', title: en ? 'Paste reference images (Ctrl+V)' : 'Colar imagens de referência (Ctrl+V)', desc: '', color: '#181820', done: false, tags: [{ text: en ? 'Tip' : 'Dica', color: '#3b82f6' }], checklist: [] }
          ]
        },
        {
          id: 'wk_c2', title: en ? 'Doing' : 'Fazendo', headerColor: '#1d4ed8', bodyColor: '#172554',
          cards: [
            {
              id: 'wk_cd2', title: en ? 'Explore WarriorBoard templates' : 'Explorar os templates prontos', desc: '', color: '#0f172a', done: false,
              tags: [{ text: 'v1.4', color: '#a855f7' }],
              checklist: [
                { text: en ? 'Open Home' : 'Ir na Home', done: true },
                { text: en ? 'Click + New Board' : 'Clicar em + Novo Quadro', done: false }
              ]
            }
          ]
        },
        {
          id: 'wk_c3', title: en ? 'Done' : 'Concluído', headerColor: '#14532d', bodyColor: '#0f291e',
          cards: [
            { id: 'wk_cd3', title: en ? 'Launch WarriorBoard!' : 'Abrir o WarriorBoard!', desc: '', color: '#0a1c14', done: true, tags: [{ text: 'OK', color: '#22c55e' }], checklist: [] }
          ]
        }
      ]
    }
  ];

  const title = en ? 'Welcome to WarriorBoard' : 'Bem-vindo ao WarriorBoard';
  return wrapBoardTemplateData(title, objsList, { autoFit: true });
}

function materializeSelectedTemplateData(boardTitle, customRawData = null) {
  if (customRawData && typeof customRawData === 'object') {
    const cloned = JSON.parse(JSON.stringify(customRawData));
    if (Array.isArray(cloned.boards) && cloned.boards.length) {
      cloned.boards[0].name = boardTitle || cloned.boards[0].name || 'Quadro 1';
      cloned.boards[0].autoFitOnLoad = (cloned.boards[0].objs || []).length > 0;
      cloned.activeBoardId = cloned.boards[0].id || 1;
      return cloned;
    }
  }
  const tplId = (wbSelectedTpl && wbSelectedTpl.kind === 'builtin') ? wbSelectedTpl.id : 'blank';
  if (tplId === 'blank') {
    return wrapBoardTemplateData(boardTitle, [], { autoFit: false });
  }
  const objsList = buildBuiltinTemplateObjects(tplId);
  return wrapBoardTemplateData(boardTitle, objsList, { autoFit: true });
}

function generateThumbnailForBoardData(data) {
  if (!data || !Array.isArray(data.boards) || !data.boards.length || typeof generateBoardThumbnail !== 'function') return '';
  const b0 = data.boards[0];
  const prevObjs = objs, prevBgCol = bgColor, prevBgMode = bgMode;
  try {
    objs = Array.isArray(b0.objs) ? b0.objs : [];
    bgColor = b0.bgColor || '#000000';
    bgMode = b0.bgMode || 'dots';
    return generateBoardThumbnail();
  } catch (_) {
    return '';
  } finally {
    objs = prevObjs;
    bgColor = prevBgCol;
    bgMode = prevBgMode;
  }
}

async function fetchCustomTemplatesList() {
  if (isDesktopApp && window.pywebview?.api?.list_custom_templates) {
    try {
      const res = await window.pywebview.api.list_custom_templates();
      if (res && res.ok && Array.isArray(res.templates)) {
        wbCustomTemplatesCache = res.templates;
        return wbCustomTemplatesCache;
      }
    } catch (_) {}
  }
  try {
    const raw = JSON.parse(localStorage.getItem(WB_CUSTOM_TPL_LS_KEY) || '[]');
    if (Array.isArray(raw)) {
      wbCustomTemplatesCache = raw;
      return wbCustomTemplatesCache;
    }
  } catch (_) {}
  wbCustomTemplatesCache = [];
  return wbCustomTemplatesCache;
}

async function loadCustomTemplatePayload(item) {
  if (!item) return null;
  if (item.data && typeof item.data === 'object') return item.data;
  if (isDesktopApp && item.filename && window.pywebview?.api?.get_custom_template) {
    try {
      const res = await window.pywebview.api.get_custom_template(item.filename);
      if (res && res.ok && res.data) return res.data;
    } catch (_) {}
  }
  return null;
}

async function saveCurrentBoardAsTemplateFlow() {
  if (editing) finishEdit();
  closePopovers();
  const curStem = (isDesktopApp && activeFileName)
    ? stemName(activeFileName)
    : ((boards.find(b => b.id === activeBoardId) || boards[0])?.name || '');
  const defName = curStem || (getWbLang() === 'en' ? 'My Template' : 'Meu Modelo');
  const pickedName = await wbPrompt(t('tpl.save_prompt'), defName, {
    confirmText: t('dash.modal.save_btn'),
    cancelText: t('dash.modal.cancel_btn')
  });
  if (pickedName === null) return;
  const cleanName = pickedName.trim() || defName;

  syncCurrentBoard();
  const fullClone = JSON.parse(JSON.stringify(getFullData()));
  delete fullClone.toolbarConfig;
  const thumb = generateBoardThumbnail();

  if (isDesktopApp && window.pywebview?.api?.save_custom_template) {
    const res = await window.pywebview.api.save_custom_template(cleanName, JSON.stringify(fullClone, null, 2), thumb);
    if (res && res.ok) {
      showKbToast(t('tpl.saved_toast', { name: res.stem || cleanName }));
    } else if (res && res.error) {
      showKbToast(res.error);
    }
    return;
  }

  try {
    const list = await fetchCustomTemplatesList();
    list.unshift({
      filename: 'local_' + Date.now() + '.json',
      stem: cleanName,
      mtime: Date.now() / 1000,
      thumb,
      data: fullClone
    });
    localStorage.setItem(WB_CUSTOM_TPL_LS_KEY, JSON.stringify(list.slice(0, 30)));
    showKbToast(t('tpl.saved_toast', { name: cleanName }));
  } catch (_) {}
}

async function deleteCustomTemplateItem(item) {
  if (!item) return;
  const ok = await wbConfirm(t('tpl.del_confirm', { name: item.stem || item.filename }), {
    confirmText: t('dash.modal.del_btn'),
    cancelText: t('dash.modal.cancel_btn'),
    danger: true
  });
  if (!ok) return;

  if (isDesktopApp && window.pywebview?.api?.delete_custom_template) {
    await window.pywebview.api.delete_custom_template(item.filename);
  } else {
    const next = wbCustomTemplatesCache.filter(x => x.filename !== item.filename);
    try { localStorage.setItem(WB_CUSTOM_TPL_LS_KEY, JSON.stringify(next)); } catch (_) {}
  }
  if (wbSelectedTpl.kind === 'custom' && wbSelectedTpl.filename === item.filename) {
    wbSelectedTpl = { kind: 'builtin', id: 'blank', filename: '', name: '' };
  }
  await renderDashTemplatePicker();
  showKbToast(t('tpl.deleted_toast'));
}

function applySuggestedTemplateNameIfAuto(suggested) {
  const inp = $('dashModalInput');
  if (!inp || !wbDashInputAutoManaged) return;
  const fallback = t('dash.modal.default_name', { n: (desktopFiles ? desktopFiles.length : 0) + 1 });
  inp.value = suggested || fallback;
}

async function renderDashTemplatePicker() {
  const builtinGrid = $('dashBuiltinTplGrid');
  const customWrap = $('dashCustomTplWrap');
  const customGrid = $('dashCustomTplGrid');
  if (!builtinGrid) return;

  const builtins = getBuiltinTemplatesMeta();
  builtinGrid.innerHTML = '';
  builtins.forEach(tpl => {
    const card = document.createElement('button');
    card.type = 'button';
    const isSel = wbSelectedTpl.kind === 'builtin' && wbSelectedTpl.id === tpl.id;
    card.className = 'dash-tpl-card' + (isSel ? ' on' : '');
    card.style.setProperty('--tpl-accent', tpl.accent);
    card.innerHTML = `
      <div class="dash-tpl-head">
        <span class="dash-tpl-ico">${tpl.icon}</span>
        <span class="dash-tpl-name">${escapeHtmlSafe(tpl.name)}</span>
      </div>
      <div class="dash-tpl-desc">${escapeHtmlSafe(tpl.desc)}</div>
    `;
    card.onclick = () => {
      wbSelectedTpl = { kind: 'builtin', id: tpl.id, filename: '', name: tpl.name };
      applySuggestedTemplateNameIfAuto(tpl.suggestedTitle);
      renderDashTemplatePickerSelectionOnly();
    };
    card.ondblclick = () => {
      wbSelectedTpl = { kind: 'builtin', id: tpl.id, filename: '', name: tpl.name };
      applySuggestedTemplateNameIfAuto(tpl.suggestedTitle);
      confirmDashModal();
    };
    card.dataset.tplKind = 'builtin';
    card.dataset.tplId = tpl.id;
    builtinGrid.appendChild(card);
  });

  const customs = await fetchCustomTemplatesList();
  if (!customWrap || !customGrid) return;
  if (!customs.length) {
    customWrap.style.display = 'none';
    customGrid.innerHTML = '';
    return;
  }

  customWrap.style.display = 'flex';
  customGrid.innerHTML = '';
  customs.forEach(item => {
    const card = document.createElement('div');
    const isSel = wbSelectedTpl.kind === 'custom' && wbSelectedTpl.filename === item.filename;
    card.className = 'dash-tpl-card is-custom' + (isSel ? ' on' : '');
    card.style.setProperty('--tpl-accent', '#a78bfa');
    card.dataset.tplKind = 'custom';
    card.dataset.tplFn = item.filename;

    const thumbHtml = item.thumb
      ? `<img src="${item.thumb}" alt="" class="dash-tpl-mini-img">`
      : `<span class="dash-tpl-ico">✨</span>`;

    card.innerHTML = `
      <div class="dash-tpl-head">
        ${thumbHtml}
        <span class="dash-tpl-name">${escapeHtmlSafe(item.stem || item.filename)}</span>
        <button type="button" class="dash-tpl-del" title="${escapeHtmlSafe(t('dash.del_tip'))}">🗑</button>
      </div>
      <div class="dash-tpl-desc">${escapeHtmlSafe(t('tpl.custom_sub'))}</div>
    `;
    const delBtn = card.querySelector('.dash-tpl-del');
    if (delBtn) {
      delBtn.onclick = ev => {
        ev.stopPropagation();
        deleteCustomTemplateItem(item);
      };
    }
    card.onclick = () => {
      wbSelectedTpl = { kind: 'custom', id: '', filename: item.filename, name: item.stem || '' };
      applySuggestedTemplateNameIfAuto(item.stem || '');
      renderDashTemplatePickerSelectionOnly();
    };
    card.ondblclick = ev => {
      if (ev.target.closest('.dash-tpl-del')) return;
      wbSelectedTpl = { kind: 'custom', id: '', filename: item.filename, name: item.stem || '' };
      applySuggestedTemplateNameIfAuto(item.stem || '');
      confirmDashModal();
    };
    customGrid.appendChild(card);
  });
}

function renderDashTemplatePickerSelectionOnly() {
  document.querySelectorAll('#dashTemplateSection .dash-tpl-card').forEach(el => {
    if (el.dataset.tplKind === 'builtin') {
      el.classList.toggle('on', wbSelectedTpl.kind === 'builtin' && wbSelectedTpl.id === el.dataset.tplId);
    } else if (el.dataset.tplKind === 'custom') {
      el.classList.toggle('on', wbSelectedTpl.kind === 'custom' && wbSelectedTpl.filename === el.dataset.tplFn);
    }
  });
}

async function ensureFirstLaunchWelcomeBoard(st) {
  if (!st || !st.needs_welcome_board || !window.pywebview?.api?.seed_welcome_board) return st;
  try {
    const welcomeData = buildWelcomeBoardData();
    const welcomeTitle = welcomeData.boards[0].name;
    const thumb = generateThumbnailForBoardData(welcomeData);
    const seeded = await window.pywebview.api.seed_welcome_board(welcomeTitle, JSON.stringify(welcomeData, null, 2), thumb);
    if (seeded && seeded.ok) {
      return { ...st, files: seeded.files || st.files, active_file: seeded.active_file || st.active_file, needs_welcome_board: false };
    }
  } catch (_) {}
  return st;
}

async function recreateWelcomeBoardFlow() {
  const welcomeData = buildWelcomeBoardData();
  const welcomeTitle = welcomeData.boards[0].name;
  const thumb = generateThumbnailForBoardData(welcomeData);

  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) {
    closeSettingsModal();
  }

  if (isDesktopApp && window.pywebview?.api?.create_file) {
    if (!isDashboardOpen && boardLoadedInSession && activeFileName) {
      await saveToDesktopNow(generateBoardThumbnail());
    }
    const res = await window.pywebview.api.create_file(welcomeTitle, false, JSON.stringify(welcomeData, null, 2), thumb);
    if (res && res.ok) {
      activeFileName = res.active_file;
      desktopFiles = res.files || [];
      syncDesktopConnMeta(res);
      boardLoadedInSession = true;
      lastThumbSaveTs = Date.now();
      if (res.data) loadDataObject(res.data);
      $('dashboardOverlay')?.classList.remove('open');
      isDashboardOpen = false;
      resize();
      draw();
      showKbToast(t('tpl.welcome_created_toast'));
    } else if (res && res.error) {
      showKbToast(res.error);
    }
    return;
  }

  loadDataObject(welcomeData);
  showKbToast(t('tpl.welcome_created_toast'));
}

if ($('saveAsTemplateBtn')) {
  $('saveAsTemplateBtn').onclick = () => saveCurrentBoardAsTemplateFlow();
}
if ($('dashModalInput')) {
  $('dashModalInput').addEventListener('input', () => {
    wbDashInputAutoManaged = false;
  });
}
