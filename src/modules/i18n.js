// ---------- INTERNACIONALIZAÇÃO (PT-BR / EN) ----------
const WB_APP_VERSION = '1.8.1';

const WB_DEFAULT_SHORTCUTS = {
  select: 'v',
  hand: 'h',
  text: 't',
  note: 'n',
  checklist: 'l',
  frame: 'f',
  table: 'g',
  rect: '',
  square: '',
  ellipse: '',
  arrow: 'a',
  fixed_link: 'c',
  pen: 'p',
  highlighter: 'm',
  eraser: 'x',
  kanban: 'k'
};

const WB_I18N = {
  pt: {
    // Home / Dashboard
    'dash.search_ph': 'Buscar quadros...',
    'dash.settings_tip': 'Configurações (Ctrl+,)',
    'dash.new_board': 'Novo Quadro',
    'dash.new_board_sub': 'Em branco ou com Template',
    'dash.new_board_tip': 'Criar novo quadro em branco ou a partir de um modelo pronto',
    'dash.open_preview': 'Abra para gerar miniatura',
    'dash.connected': 'Conectada',
    'dash.disconnect_tip': 'Clique para desconectar esta board das demais',
    'dash.disconnected_toast': 'Board desconectada!',
    'dash.rename_tip': 'Renomear quadro',
    'dash.dup_tip': 'Duplicar quadro',
    'dash.del_tip': 'Excluir quadro',
    'dash.saved_in_folder': 'Salvo na pasta',
    'dash.today': 'Hoje',
    'dash.yesterday': 'Ontem',
    'dash.empty_folder': 'Nenhum quadro encontrado nesta pasta. Clique em "+" para criar o primeiro ou importe um JSON nas Configurações (⚙).',
    'dash.empty_search': 'Nenhum quadro encontrado para "{q}".',
    'dash.modal.create_title': 'Novo Quadro',
    'dash.modal.create_desc': 'Escolha um nome para o novo quadro:',
    'dash.modal.create_btn': 'Criar Quadro',
    'dash.modal.default_name': 'Quadro {n}',
    'dash.modal.rename_title': 'Renomear Quadro',
    'dash.modal.rename_desc': 'Novo nome para "{name}":',
    'dash.modal.save_btn': 'Salvar',
    'dash.modal.del_title': 'Excluir Quadro',
    'dash.modal.del_desc': 'Tem certeza que deseja excluir "{name}"? O arquivo será removido da pasta.',
    'dash.modal.del_btn': 'Excluir',
    'dash.modal.cancel_btn': 'Cancelar',
    'dash.toast.renamed': 'Quadro renomeado!',
    'dash.toast.deleted': 'Quadro excluído.',
    'dash.toast.duplicated': 'Quadro duplicado!',
    'dash.toast.folder_updated': 'Pasta de quadros atualizada!',
    'dash.toast.imported': 'Quadro importado com sucesso!',
    'dash.toast.already_in_folder': 'Este quadro já está na pasta atual.',
    'dash.toast.saved': 'Quadro salvo!',
    'dash.sidebar_title': 'Criar Novo',
    'dash.mod.whiteboard': 'Quadro Branco',
    'dash.mod.pixel': 'Pixel Art',
    'dash.mod.draw': 'Desenho',
    'dash.mod.editor': 'Editor',
    'dash.coming_soon': 'Em breve',
    'dash.coming_soon_toast': '{name} — em breve!',
    'dash.coming_soon_sec': 'O módulo {name} estará disponível em uma próxima atualização.',
    'dash.expand_more': 'Mostrar mais ({n})',
    'dash.collapse_less': 'Recolher',
    'px.new_title': 'Novo Pixel Art',
    'px.new_name': 'Nome do projeto',
    'px.new_size': 'Tamanho da grade',
    'px.new_custom': 'Personalizado',
    'px.create': 'Criar Pixel Art',
    'px.back_home': '← Home',
    'px.tool.pencil': 'Lápis (B)',
    'px.tool.eraser': 'Borracha (E)',
    'px.tool.dither': 'Dithering (D) · Shift inverte',
    'px.tool.spray': 'Spray / Ruído (S)',
    'px.tool.shade': 'Clarear / Escurecer (U) · Shift inverte',
    'px.tool.bucket': 'Balde (G)',
    'px.tool.eyedropper': 'Conta-gotas (I)',
    'px.tool.line': 'Linha (L)',
    'px.tool.rect': 'Retângulo (R)',
    'px.tool.ellipse': 'Elipse / Círculo (O)',
    'px.tool.square': 'Quadrado',
    'px.tool.circle': 'Círculo',
    'px.tool.oval': 'Oval / Cápsula',
    'px.tool.triangle': 'Triângulo',
    'px.tool.tri_right': 'Triângulo Direita',
    'px.tool.tri_left': 'Triângulo Esquerda',
    'px.tool.pentagon': 'Pentágono',
    'px.tool.hexagon': 'Hexágono',
    'px.tool.heptagon': 'Heptágono',
    'px.tool.trapezoid': 'Trapézio',
    'px.tool.parallelogram': 'Paralelogramo',
    'px.tool.prism': 'Prisma 3D',
    'px.tool.star': 'Estrela',
    'px.tool.asterisk': 'Asterisco (*)',
    'px.tool.cross_x': 'Forma X',
    'px.tool.brace_left': 'Chave Esquerda {',
    'px.tool.brace_right': 'Chave Direita }',
    'px.tool.arrow_right': 'Seta (Direita)',
    'px.tool.arrow_left': 'Seta (Esquerda)',
    'px.tool.arrow_up': 'Seta (Cima)',
    'px.tool.arrow_down': 'Seta (Baixo)',
    'px.tool.arrow_both': 'Seta (Dupla)',
    'px.grp.select': 'Seleção',
    'px.grp.brushes': 'Pincéis',
    'px.grp.shapes': 'Formas',
    'px.org_tools': 'Organizar ferramentas (arraste para reordenar ou agrupar)',
    'px.org_reset': 'Restaurar ordem padrão',
    'px.org_on_toast': 'Modo organizar: arraste ferramentas para reordenar ou solte uma sobre outra para agrupar',
    'px.org_off_toast': 'Ordem das ferramentas salva',
    'px.size': 'Tam',
    'px.brush_size_tip': 'Tamanho do pincel / traço ([ / ])',
    'px.tip_toggle': 'Ponta: Quadrada / Redonda',
    'px.tip_square': 'Ponta quadrada',
    'px.tip_round': 'Ponta redonda',
    'px.shade_lighten': 'Clarear',
    'px.shade_darken': 'Escurecer',
    'px.filled': 'Preenchido',
    'px.layers': 'Camadas',
    'px.layer_default': 'Camada {n}',
    'px.layer_add': 'Nova camada',
    'px.layer_merge': 'Mesclar com inferior (Ctrl+E)',
    'px.layer_rename': 'Renomear camada:',
    'px.opacity': 'Opacidade',
    'px.transform': 'Transformar',
    'px.flip_h': '⇆ H',
    'px.flip_v': '⇅ V',
    'px.rotate_90': '↻ 90°',
    'px.resize_canvas': '⤢ Tela',
    'px.resize_title': 'Redimensionar Tela',
    'px.resize_desc': 'Altera o tamanho do canvas sem esticar os pixels.',
    'px.width': 'Largura',
    'px.height': 'Altura',
    'px.anchor_center': 'Centro',
    'px.anchor_tl': 'Topo-Esquerda',
    'px.apply': 'Aplicar',
    'px.sym_x': 'Espelho X',
    'px.sym_y': 'Espelho Y',
    'px.grid': 'Grade',
    'px.fit': 'Ajustar',
    'px.save': 'Salvar',
    'px.saved': 'Salvo',
    'px.export_png': 'Exportar PNG',
    'px.clear': 'Limpar',
    'px.clear_confirm': 'Limpar a camada ativa?',
    'px.palette': 'Paleta',
    'px.custom_color': 'Cor personalizada',
    'px.recent': 'Recentes',
    'px.empty_section': 'Nenhum pixel art ainda. Clique em "Pixel Art" na barra lateral para criar.',
    'px.rename_prompt': 'Novo nome para o Pixel Art:',
    'px.delete_confirm': 'Excluir "{name}" permanentemente?',
    'px.exported': 'PNG exportado!',
    'px.settings': 'Configurações do Pixel Art',
    'px.settings_title': 'Configurações do Pixel Art',
    'px.default_grid_lbl': 'Tamanho de grade padrão',
    'px.custom_presets_lbl': 'Presets de grade personalizados',
    'px.add_preset': '+ Adicionar',
    'px.preset_exists': 'Esse tamanho já está na lista.',
    'px.preset_added': 'Preset adicionado!',
    'px.preset_empty': 'Nenhum preset personalizado ainda.',
    'px.close': 'Fechar',
    'px.preview': 'Preview',
    'px.pixel_perfect_tip': 'Lápis Pixel-Perfect (remove cantos em L)',
    'px.tile_mode_tip': 'Modo Tile / Seamless (3×3)',
    'px.tool.select': 'Seleção (M)',
    'px.tool.wand': 'Varinha Mágica (W)',
    'px.swap_colors': 'Trocar cor primária/secundária (X)',
    'px.proj_palette': 'Paleta do Projeto',
    'px.extract_pal': 'Extrair cores do desenho',
    'px.import_pal': 'Importar paleta (.hex / .gpl)',
    'px.pal_extracted': '{n} cores extraídas!',
    'px.pal_imported': '{n} cores importadas!',
    'px.pal_invalid': 'Nenhuma cor válida encontrada no arquivo.',
    'px.alpha_lock': 'Travar transparência (Alpha Lock)',
    'px.blend_mode': 'Modo de mesclagem',
    'px.blend_normal': 'Normal',
    'px.blend_multiply': 'Multiplicar',
    'px.blend_screen': 'Tela',
    'px.blend_overlay': 'Sobrepor',
    'px.outline_btn': '▣ Outline…',
    'px.outline_done': 'Contorno aplicado!',
    'px.sel_copied': 'Seleção copiada!',
    'px.sel_empty': 'Selecione uma área primeiro.',
    'px.tool.lasso': 'Seleção Laço (Q)',
    'px.tool.replace': 'Substituir Cor (C) · Shift troca tudo',
    'px.tool.gradient': 'Degradê Dither (K)',
    'px.tolerance': 'Tol',
    'px.tolerance_tip': 'Tolerância de cor (0–100)',
    'px.export_bg_tip': 'Fundo da exportação: Transparente / Sólido (cor secundária)',
    'px.export_bg_solid': 'Exportação com fundo sólido.',
    'px.export_bg_trans': 'Exportação com fundo transparente.',
    'px.export_hex': 'Exportar .hex',
    'px.export_gpl': 'Exportar .gpl',
    'px.pal_exported': 'Paleta exportada ({n} cores)!',
    'px.crop_btn': '✂ Crop',
    'px.crop_done': 'Bordas vazias aparadas!',
    'px.crop_empty': 'Nada para aparar.',
    'px.sel_all': '⊞ Tudo',
    'px.sel_invert': '⇄ Inv. Sel',
    'px.colors_adj': 'Cores',
    'px.hsl_btn': 'Ajustar HSL…',
    'px.hsl_title': 'Ajustar HSL',
    'px.hsl_h': 'Matiz',
    'px.hsl_s': 'Saturação',
    'px.hsl_l': 'Brilho',
    'px.invert_colors': 'Inverter',
    'px.grayscale': 'Cinza',
    'px.outline_title': 'Contorno (Outline)',
    'px.out_color': 'Cor',
    'px.out_outside': 'Externo',
    'px.out_inside': 'Interno',
    'px.out_4dir': '4-direções',
    'px.out_8dir': '8-direções',
    'px.out_thick': 'Espessura',
    'px.ref_img': 'Referência',
    'px.ref_load': 'Abrir imagem de referência',
    'px.ref_clear': 'Remover referência',
    'px.layer_lock': 'Bloquear camada',
    'px.layer_locked_msg': 'Camada bloqueada!',
    'cfg.home.title': 'Ordem da Tela Inicial (Home)',
    'cfg.home.desc': 'Personalize a ordem dos botões da barra lateral esquerda e das seções da Home.',
    'cfg.home.sidebar_lbl': 'Botões da Barra Lateral',
    'cfg.home.sections_lbl': 'Seções da Home',
    'cfg.home.reset': '↺ Restaurar Ordem Padrão',

    // Connect Modal
    'conn.title': 'Conectar Quadro',
    'conn.search_ph': 'Buscar quadros...',
    'conn.new_btn': '+ Novo Quadro',
    'conn.cancel_btn': 'Cancelar',

    // Top bar & Search
    'top.undo': 'Desfazer (Ctrl+Z)',
    'top.redo': 'Refazer (Ctrl+Y)',
    'top.search_tip': 'Buscar texto no quadro (Ctrl+F)',
    'top.fit': 'Ajustar',
    'top.fit_tip': 'Centralizar conteúdo na tela',
    'top.zoom_tip': 'Clique para voltar a 100%',

    // Popover: Cor & Grossura
    'style.title': 'Cor Padrão / Seleção',
    'style.fill_btn': '🎨 Interna',
    'style.border_btn': '▢ Borda',
    'style.custom_col': 'Personalizada',
    'style.stroke': 'Grossura',
    'style.new_arrows': 'Novas setas',
    'style.straight': '╱ Reta',
    'style.curved': '∿ Curva',
    'style.arrow_head': 'Ponta da seta',
    'style.def_font': 'Fonte padrão',
    'style.font_size': 'Tam. fonte',
    'pal.fav5': 'Favoritas (5)',
    'pal.fav25': 'Favoritas (5×5)',
    'pal.right_edit': 'Botão dir. edita',
    'pal.recents': 'Recentes',

    // Popover: Quadro & Interface
    'menu.board_ui': 'Quadro & Interface',
    'menu.upload_img': '🖼 Subir Imagem do PC (ou Ctrl+V)',
    'menu.open_settings': '⚙ Configurações... (Ctrl+,)',
    'menu.open_shortcuts': '⌨️ Atalhos Rápidos (? / F1)',
    'menu.this_board_bg': 'Fundo deste Quadro',
    'menu.bg_none': '⬛ Liso',
    'menu.bg_dots': '⠿ Pontos',
    'menu.bg_grid': '▦ Grade',
    'menu.bg_color': 'Cor do fundo',
    'menu.file_export': 'Arquivo & Exportação',
    'menu.link_json': '💾 Vincular JSON no PC (Auto-Save)',
    'menu.export_json': '⬇️ Exportar Cópia JSON... (Ctrl+S)',
    'menu.download_json': '⬇️ Baixar Cópia JSON (Ctrl+S)',
    'menu.export_hub': '📤 Exportar Quadro / Seleção... (Ctrl+E)',
'menu.popout': '↗ Abrir quadro em nova janela',
'menu.popout_err': 'Não foi possível abrir a nova janela.',
'popout.title': 'Aviso — janela popout',
'popout.msg1': 'Se o mesmo quadro estiver aberto nas duas janelas, vale o último salvamento. Não é bom editar o mesmo quadro nos dois lados ao mesmo tempo.',
'popout.msg2': 'Mudanças de configuração feitas na janela popout não são salvas. Altere as configurações na janela principal.',
'popout.dontshow': 'Não mostrar essa mensagem novamente',
'popout.ok': 'Entendi',
    'menu.save_template': '✨ Salvar Quadro como Template...',
    'menu.clear_board': '🗑 Limpar Quadro Atual',
    'ctx.export_frame': '📤 Frame',
    'ctx.export_tip': 'Exportar Seleção / Frame em PNG, PDF ou JSON (Ctrl+E)',
    'menu.clear_confirm': 'Limpar todos os itens deste quadro?',
    'menu.clear_btn': 'Limpar',

    // Settings Window
    'cfg.window_title': 'Configurações',
    'cfg.nav.general': '📁 Geral & Arquivos',
    'cfg.nav.board': '🎨 Quadro & Texto',
    'cfg.nav.components': '🧩 Temas & Kanban',
    'cfg.nav.toolbar': '🎛 Barra & Pastas',
    'cfg.nav.shortcuts': '⌨️ Atalhos & Mouse',
    'cfg.nav.pixelart': '👾 Pixel Art',
    'cfg.nav.about': 'ℹ️ Sobre & Versão',

    'cfg.gen.lang_title': 'Idioma da Interface',
    'cfg.gen.lang_desc': 'Altera imediatamente os textos dos menus, Home e janelas.',
    'cfg.gen.folder_title': 'Pasta de Salvamento das Boards',
    'cfg.gen.folder_desc': 'Local onde os arquivos das suas boards ficam salvos automaticamente.',
    'cfg.gen.change_folder': '📁 Alterar Pasta',
    'cfg.gen.open_folder': '📂 Abrir no Explorer',
    'cfg.gen.import_json': '📥 Importar Board (.wboard / .json)',
  'cfg.bk.title': 'Backups automáticos & arquivos .wboard',
  'cfg.bk.desc': 'O WarriorBoard guarda até 3 versões anteriores de cada quadro (a cada ~5 min de edição) em .backups, ao lado dos quadros.',
  'cfg.bk.restore_btn': '🕘 Restaurar versão anterior…',
  'cfg.bk.open_folder': '📂 Abrir pasta de backups',
  'cfg.bk.assoc_on': '🔗 Abrir .wboard com duplo clique',
  'cfg.bk.assoc_off': '🔗 Remover associação .wboard',
  'cfg.bk.title_dlg': 'Restaurar versão de “{name}”',
  'cfg.bk.empty': 'Ainda não há backups deste quadro. Eles aparecem após algumas edições salvas.',
  'cfg.bk.restore': 'Restaurar',
  'cfg.bk.confirm': 'Restaurar a versão de {when}? A versão atual será guardada como backup antes.',
  'cfg.bk.done': 'Versão restaurada.',
  'cfg.bk.close': 'Fechar',
  'cfg.bk.tag_legacy': 'original (.json antigo)',
  'cfg.bk.tag_deleted': 'antes de excluir',
  'cfg.bk.tag_restore': 'antes de restaurar',
  'cfg.bk.mode_portable': 'Modo Portátil: config e quadros ficam na pasta do app.',
  'cfg.bk.mode_installed': 'Modo Instalado: config em {root}.',
  'cfg.bk.assoc_ok': 'Duplo clique em .wboard abre este app.',
  'cfg.bk.assoc_none': 'Duplo clique em .wboard ainda não está associado.',
  'cfg.bk.assoc_dev': 'Associação disponível só no WarriorBoard.exe.',
    'cfg.gen.profile_title': 'Perfil de Preferências',
    'cfg.gen.profile_desc': 'Exporte ou importe todas as suas cores favoritas, temas, padrão de Kanban e atalhos.',
    'cfg.gen.export_prefs': '⬆️ Exportar Preferências',
    'cfg.gen.import_prefs': '⬇️ Importar Preferências',
    'cfg.gen.recreate_welcome': '✨ Recriar Quadro de Boas-vindas',
    'cfg.gen.prefs_exported': 'Preferências exportadas com sucesso!',
    'cfg.gen.prefs_imported': 'Preferências importadas e aplicadas!',

    'cfg.brd.def_bg_title': 'Padrão para Novas Boards',
    'cfg.brd.def_bg_desc': 'Define a cor de fundo e o estilo de grade iniciais ao criar um novo quadro.',
    'cfg.brd.def_bg_style': 'Estilo padrão do fundo',
    'cfg.brd.def_bg_col': 'Cor padrão do fundo',
    'cfg.brd.apply_cur_board': 'Aplicar no quadro aberto agora',
    'cfg.brd.applied_cur': 'Fundo aplicado ao quadro atual!',
    'cfg.brd.widths_title': 'Largura Máxima Automática (Quebra de Linha)',
    'cfg.brd.widths_desc': 'Largura máxima (em px) antes de quebrar linha sozinho. Redimensionar manualmente um item cria limite próprio nele.',
    'cfg.brd.note_max': 'Largura máxima do Post-it',
    'cfg.brd.text_max': 'Largura máxima da Caixa de Texto',
    'cfg.brd.fav_title': 'Cores Favoritas (Grade 5×5)',
    'cfg.brd.fav_desc': 'Clique em qualquer cor abaixo para editá-la. Os 5 primeiros slots aparecem na linha rápida de Quadro & Interface.',
    'cfg.brd.fav_reset': '↺ Restaurar Cores Padrão',
    'cfg.brd.fav_top5_hint': '★ Os slots 1 a 5 formam a linha rápida de 5 cores favoritas no menu Quadro & Interface.',

    'cfg.cmp.themes_title': 'Temas de Cores (Tabela, Checklist e Kanban)',
    'cfg.cmp.themes_desc': 'Escolha o tema inicial ao criar cada item e crie/edite seus próprios temas rápidos.',
    'cfg.cmp.def_table_theme': 'Tema padrão da Tabela',
    'cfg.cmp.def_check_theme': 'Tema padrão da Checklist',
    'cfg.cmp.classic_default': 'Padrão Clássico (Escuro Azul)',
    'cfg.cmp.custom_themes': 'Meus Temas Personalizados',
    'cfg.cmp.add_theme': '+ Novo Tema de Cores',
    'cfg.cmp.no_custom_themes': 'Nenhum tema personalizado criado ainda. Clique em "+ Novo Tema de Cores" para criar.',
    'cfg.cmp.th_name': 'Nome',
    'cfg.cmp.th_bg': 'Fundo',
    'cfg.cmp.th_bar': 'Cabeç./Barra',
    'cfg.cmp.th_brd': 'Borda',
    'cfg.cmp.kb_title': 'Kanban Padrão Personalizado',
    'cfg.cmp.kb_desc': 'Configure exatamente como um novo Kanban nasce ao clicar na ferramenta (cores, quantidade de colunas, nomes e cards iniciais).',
    'cfg.cmp.kb_preset_lbl': 'Carregar base de cores:',
    'cfg.cmp.kb_bg': 'Fundo do Kanban',
    'cfg.cmp.kb_bar': 'Barra do Topo',
    'cfg.cmp.kb_brd': 'Borda',
    'cfg.cmp.kb_cols_lbl': 'Colunas Iniciais ({n})',
    'cfg.cmp.kb_add_col': '+ Adicionar Coluna',
    'cfg.cmp.kb_reset': '↺ Restaurar Kanban Original',
    'cfg.cmp.kb_col_name_ph': 'Nome da coluna...',
    'cfg.cmp.kb_col_cards_ph': 'Cards iniciais (1 por linha, opcional)',
    'cfg.cmp.kb_col_head_tip': 'Cor do cabeçalho da coluna',
    'cfg.cmp.kb_col_body_tip': 'Cor do corpo da coluna',

    'cfg.tb.title': 'Ordem, Pastas e Posição das Ferramentas',
    'cfg.tb.desc': 'Organize a ordem dos botões, agrupe ferramentas em pastas expansíveis, adicione divisores ou oculte itens.',
    'cfg.tb.dock_pos': 'Posição da Barra Principal',
    'cfg.tb.open_live_main': '🎛 Abrir Editor Flutuante (Barra Principal)',
    'cfg.tb.open_live_top': '🎛 Abrir Editor Flutuante (Barra Superior)',
    'cfg.tb.show_keys_lbl': 'Mostrar letra de atalho nos botões da barra',
    'cfg.tb.show_keys_desc': 'Exibe a tecla rápida (V, H, T, N...) discreta no canto de cada ferramenta.',

    'cfg.sc.behav_title': 'Navegação, Mouse e Comportamento',
    'cfg.sc.trackpad_lbl': 'Modo Trackpad / Notebook',
    'cfg.sc.trackpad_desc': 'Arrastar 2 dedos move a tela (Pan) e pinça / Ctrl+Scroll aplica Zoom.',
    'cfg.sc.autoreturn_lbl': 'Voltar para Selecionar (V) após criar item',
    'cfg.sc.autoreturn_desc': 'Escolha em quais ferramentas a seta de seleção volta sozinha após criar um item. Ex.: formas voltam, lápis continua ativo.',
    'cfg.ar.shapes': 'Formas (todas)', 'cfg.ar.line': 'Linhas', 'cfg.ar.image': 'Imagens coladas / enviadas',
    'cfg.sc.group_tools': 'Ferramentas', 'cfg.sc.group_shapes': 'Formas', 'cfg.sc.group_folders': 'Pastas da barra de ferramentas',
    'cfg.sc.zoom_speed_lbl': 'Velocidade do Zoom (Scroll / Pinça)',
    'cfg.sc.bounce_lbl': 'Filtro Anti-Bounce do Mouse (ms)',
    'cfg.sc.bounce_desc': 'Evita linhas soltas se o botão do mouse falhar rapidamente durante o clique/arraste (0 = desligado, padrão = 55ms).',
    'cfg.sc.undo_lbl': 'Limite do Histórico Desfazer (Ctrl+Z)',
    'cfg.sc.keys_title': 'Atalhos das Ferramentas (Teclado & Mouse)',
    'cfg.sc.keys_desc': 'Clique no atalho e pressione tecla, Shift, Alt, F2–F12 ou botão lateral do mouse (Mouse 4 / Mouse 5). Use ⚡/✋ ao lado para escolher entre Alternar (1 clique) ou Enquanto Segurar.',
    'cfg.sc.press_key': 'Tecla ou Mouse...',
    'cfg.sc.mode_toggle': '⚡ Alternar',
    'cfg.sc.mode_hold': '✋ Segurar',
    'cfg.sc.mode_toggle_tip': 'Modo Alternar: aperte 1× para trocar de ferramenta. Clique para mudar para "Enquanto Segurar".',
    'cfg.sc.mode_hold_tip': 'Modo Enquanto Segurar: ativa a ferramenta enquanto mantiver pressionado e volta à anterior ao soltar.',
    'cfg.sc.clear_tip': 'Clique para gravar novo atalho · Botão direito (ou Delete) limpa',
    'cfg.sc.reset_keys': '↺ Restaurar Atalhos Padrão',
    'cfg.sc.open_f1': '⌨️ Abrir Painel Rápido de Atalhos (F1 / ?)',

    'cfg.abt.subtitle': 'Quadro Branco Infinito de Alta Performance para Criação, Estudos e Projetos',
    'cfg.abt.version': 'Versão',
    'cfg.abt.engine': 'Motor Gráfico',
    'cfg.abt.engine_val': 'HTML5 Canvas 2D + Viewport Culling + Image Mipmaps (WebView2)',
    'cfg.abt.storage': 'Pasta Atual de Dados',
    'cfg.abt.logs_title': 'Diagnóstico & Logs Locais',
    'cfg.abt.logs_desc': 'Erros inesperados são gravados localmente com rotação automática em app.log (sem envio externo de dados).',
    'cfg.abt.open_log': '📄 Abrir app.log',
    'cfg.abt.open_log_dir': '📂 Abrir Pasta do Log',
    'cfg.abt.license': 'Código aberto sob licença MIT — Fontes nativas do sistema Windows e componentes permissivos.',

    // Quick Shortcuts Modal (? / F1)
    'f1.title': '⌨️ Atalhos Rápidos & Gestos',
    'f1.sec_tools': 'Ferramentas',
    'f1.sec_edit': 'Edição & Camadas',
    'f1.sec_nav': 'Navegação & Quadro',
    'f1.pan_mouse': 'Arrastar tela (Pan)',
    'f1.pan_mouse_val': 'Espaço + Arrastar / Botão do Meio',
    'f1.zoom': 'Zoom no cursor',
    'f1.zoom_val': 'Scroll do Mouse (ou Ctrl+Scroll no Modo Trackpad)',
    'f1.edit_item': 'Editar texto do item selecionado',
    'f1.dup': 'Duplicar seleção',
    'f1.group': 'Agrupar / Desagrupar',
    'f1.lock': 'Travar / Destravar item',
    'f1.front_back': 'Trazer p/ frente / Enviar p/ trás',
    'f1.search': 'Buscar texto no quadro',
    'f1.save': 'Salvar agora / Exportar JSON',
    'f1.export': 'Exportar em PNG / PDF / JSON',
    'f1.settings': 'Abrir Configurações',
    'f1.fullscreen': 'Tela Cheia (Fullscreen)',
    'f1.help': 'Abrir/fechar este painel de atalhos',

    // Export Modal (Ctrl+E)
    'exp.title': '📤 Exportar Quadro / Seleção',
    'exp.scope_lbl': 'Área de Exportação',
    'exp.scope_board': '🗺 Quadro Inteiro',
    'exp.scope_sel': '🎯 Seleção ({n})',
    'exp.scope_frame': '⊞ Frame / Painel',
    'exp.frame_pick_lbl': 'Escolher Frame:',
    'exp.frame_inc_box': 'Mostrar borda tracejada e título do Frame',
    'exp.fmt_lbl': 'Formato do Arquivo',
    'exp.fmt_png': '🖼 PNG (Imagem)',
    'exp.fmt_pdf': '📄 PDF (Alta Definição)',
    'exp.fmt_json': '📦 JSON (Backup)',
    'exp.scale_lbl': 'Resolução / Escala (DPI)',
    'exp.scale_1x': '1× Padrão',
    'exp.scale_2x': '2× Alta (HD)',
    'exp.scale_4x': '4× Ultra (Impressão)',
    'exp.bg_lbl': 'Fundo da Exportação',
    'exp.bg_solid': '⬛ Cor do Quadro',
    'exp.bg_trans': '🏁 Transparente',
    'exp.inc_grid': 'Incluir pontos / grade do fundo',
    'exp.pad_lbl': 'Margem Externa',
    'exp.pad_none': '0px (Justa)',
    'exp.pad_std': '32px (Padrão)',
    'exp.pad_wide': '64px (Ampla)',
    'exp.empty_warn': 'Não há itens visíveis na área escolhida para exportar.',
    'exp.clamped_note': 'Escala ajustada p/ limite seguro ({s}×)',
    'exp.res_preview': 'Saída estimada: {w} × {h} px ({n} itens)',
    'exp.json_preview': 'Backup editável WarriorBoard ({n} itens na área)',
    'exp.cancel_btn': 'Cancelar',
    'exp.confirm_btn': '📤 Exportar Agora',
    'exp.exporting_btn': 'Gerando arquivo...',
    'exp.toast_png': 'Imagem PNG exportada com sucesso!',
    'exp.toast_pdf': 'Documento PDF exportado com sucesso!',
    'exp.toast_json': 'Backup JSON exportado com sucesso!',
    'exp.err_prefix': 'Erro ao exportar: ',

    // Templates & Welcome Board
    'tpl.pick_lbl': 'Escolher Modelo (Template)',
    'tpl.custom_lbl': 'Meus Templates Salvos',
    'tpl.custom_sub': 'Modelo personalizado salvo por você',
    'tpl.save_prompt': 'Nome para salvar este quadro como Template:',
    'tpl.saved_toast': 'Template "{name}" salvo em Novo Quadro!',
    'tpl.del_confirm': 'Excluir o template personalizado "{name}"?',
    'tpl.deleted_toast': 'Template removido.',
    'tpl.welcome_created_toast': 'Quadro de Boas-vindas criado!'
  },

  en: {
    // Home / Dashboard
    'dash.search_ph': 'Search boards...',
    'dash.settings_tip': 'Settings (Ctrl+,)',
    'dash.new_board': 'New Board',
    'dash.new_board_sub': 'Blank or from Template',
    'dash.new_board_tip': 'Create a blank board or start from a template',
    'dash.open_preview': 'Open to generate preview',
    'dash.connected': 'Connected',
    'dash.disconnect_tip': 'Click to disconnect this board from others',
    'dash.disconnected_toast': 'Board disconnected!',
    'dash.rename_tip': 'Rename board',
    'dash.dup_tip': 'Duplicate board',
    'dash.del_tip': 'Delete board',
    'dash.saved_in_folder': 'Saved in folder',
    'dash.today': 'Today',
    'dash.yesterday': 'Yesterday',
    'dash.empty_folder': 'No boards found in this folder. Click "+" to create your first board or import a JSON in Settings (⚙).',
    'dash.empty_search': 'No boards found for "{q}".',
    'dash.modal.create_title': 'New Board',
    'dash.modal.create_desc': 'Choose a name for the new board:',
    'dash.modal.create_btn': 'Create Board',
    'dash.modal.default_name': 'Board {n}',
    'dash.modal.rename_title': 'Rename Board',
    'dash.modal.rename_desc': 'New name for "{name}":',
    'dash.modal.save_btn': 'Save',
    'dash.modal.del_title': 'Delete Board',
    'dash.modal.del_desc': 'Are you sure you want to delete "{name}"? The file will be removed from the folder.',
    'dash.modal.del_btn': 'Delete',
    'dash.modal.cancel_btn': 'Cancel',
    'dash.toast.renamed': 'Board renamed!',
    'dash.toast.deleted': 'Board deleted.',
    'dash.toast.duplicated': 'Board duplicated!',
    'dash.toast.folder_updated': 'Boards folder updated!',
    'dash.toast.imported': 'Board imported!',
    'dash.toast.already_in_folder': 'This board is already in this folder.',
    'dash.toast.saved': 'Board saved!',
    'dash.sidebar_title': 'Create New',
    'dash.mod.whiteboard': 'White Board',
    'dash.mod.pixel': 'Pixel Art',
    'dash.mod.draw': 'Draw',
    'dash.mod.editor': 'Editor',
    'dash.coming_soon': 'Soon',
    'dash.coming_soon_toast': '{name} — coming soon!',
    'dash.coming_soon_sec': 'The {name} module will be available in an upcoming update.',
    'dash.expand_more': 'Show more ({n})',
    'dash.collapse_less': 'Collapse',
    'px.new_title': 'New Pixel Art',
    'px.new_name': 'Project name',
    'px.new_size': 'Grid size',
    'px.new_custom': 'Custom',
    'px.create': 'Create Pixel Art',
    'px.back_home': '← Home',
    'px.tool.pencil': 'Pencil (B)',
    'px.tool.eraser': 'Eraser (E)',
    'px.tool.dither': 'Dithering (D) · Shift inverts',
    'px.tool.spray': 'Spray / Noise (S)',
    'px.tool.shade': 'Lighten / Darken (U) · Shift inverts',
    'px.tool.bucket': 'Fill Bucket (G)',
    'px.tool.eyedropper': 'Eyedropper (I)',
    'px.tool.line': 'Line (L)',
    'px.tool.rect': 'Rectangle (R)',
    'px.tool.ellipse': 'Ellipse / Circle (O)',
    'px.tool.square': 'Square',
    'px.tool.circle': 'Circle',
    'px.tool.oval': 'Oval / Capsule',
    'px.tool.triangle': 'Triangle',
    'px.tool.tri_right': 'Right Triangle',
    'px.tool.tri_left': 'Left Triangle',
    'px.tool.pentagon': 'Pentagon',
    'px.tool.hexagon': 'Hexagon',
    'px.tool.heptagon': 'Heptagon',
    'px.tool.trapezoid': 'Trapezoid',
    'px.tool.parallelogram': 'Parallelogram',
    'px.tool.prism': '3D Prism',
    'px.tool.star': 'Star',
    'px.tool.asterisk': 'Asterisk (*)',
    'px.tool.cross_x': 'X Shape',
    'px.tool.brace_left': 'Left Brace {',
    'px.tool.brace_right': 'Right Brace }',
    'px.tool.arrow_right': 'Arrow (Right)',
    'px.tool.arrow_left': 'Arrow (Left)',
    'px.tool.arrow_up': 'Arrow (Up)',
    'px.tool.arrow_down': 'Arrow (Down)',
    'px.tool.arrow_both': 'Arrow (Both)',
    'px.grp.select': 'Selection',
    'px.grp.brushes': 'Brushes',
    'px.grp.shapes': 'Shapes',
    'px.org_tools': 'Organize tools (drag to reorder or group)',
    'px.org_reset': 'Reset default layout',
    'px.org_on_toast': 'Organize mode: drag tools to reorder or drop onto another to group',
    'px.org_off_toast': 'Tool layout saved',
    'px.size': 'Size',
    'px.brush_size_tip': 'Brush / stroke size ([ / ])',
    'px.tip_toggle': 'Brush tip: Square / Round',
    'px.tip_square': 'Square tip',
    'px.tip_round': 'Round tip',
    'px.shade_lighten': 'Lighten',
    'px.shade_darken': 'Darken',
    'px.filled': 'Filled',
    'px.layers': 'Layers',
    'px.layer_default': 'Layer {n}',
    'px.layer_add': 'New layer',
    'px.layer_merge': 'Merge down (Ctrl+E)',
    'px.layer_rename': 'Rename layer:',
    'px.opacity': 'Opacity',
    'px.transform': 'Transform',
    'px.flip_h': '⇆ H',
    'px.flip_v': '⇅ V',
    'px.rotate_90': '↻ 90°',
    'px.resize_canvas': '⤢ Canvas',
    'px.resize_title': 'Resize Canvas',
    'px.resize_desc': 'Changes canvas dimensions without stretching pixels.',
    'px.width': 'Width',
    'px.height': 'Height',
    'px.anchor_center': 'Center',
    'px.anchor_tl': 'Top-Left',
    'px.apply': 'Apply',
    'px.sym_x': 'Mirror X',
    'px.sym_y': 'Mirror Y',
    'px.grid': 'Grid',
    'px.fit': 'Fit',
    'px.save': 'Save',
    'px.saved': 'Saved',
    'px.export_png': 'Export PNG',
    'px.clear': 'Clear',
    'px.clear_confirm': 'Clear the active layer?',
    'px.palette': 'Palette',
    'px.custom_color': 'Custom color',
    'px.recent': 'Recent',
    'px.empty_section': 'No pixel art yet. Click "Pixel Art" in the sidebar to create one.',
    'px.rename_prompt': 'New name for Pixel Art:',
    'px.delete_confirm': 'Delete "{name}" permanently?',
    'px.exported': 'PNG exported!',
    'px.settings': 'Pixel Art Settings',
    'px.settings_title': 'Pixel Art Settings',
    'px.default_grid_lbl': 'Default grid size',
    'px.custom_presets_lbl': 'Custom grid presets',
    'px.add_preset': '+ Add',
    'px.preset_exists': 'That size is already in the list.',
    'px.preset_added': 'Preset added!',
    'px.preset_empty': 'No custom presets yet.',
    'px.close': 'Close',
    'px.preview': 'Preview',
    'px.pixel_perfect_tip': 'Pixel-Perfect Pencil (removes L-corners)',
    'px.tile_mode_tip': 'Tile / Seamless Mode (3×3)',
    'px.tool.select': 'Selection (M)',
    'px.tool.wand': 'Magic Wand (W)',
    'px.swap_colors': 'Swap primary/secondary color (X)',
    'px.proj_palette': 'Project Palette',
    'px.extract_pal': 'Extract colors from art',
    'px.import_pal': 'Import palette (.hex / .gpl)',
    'px.pal_extracted': '{n} colors extracted!',
    'px.pal_imported': '{n} colors imported!',
    'px.pal_invalid': 'No valid colors found in file.',
    'px.alpha_lock': 'Alpha Lock (preserve transparency)',
    'px.blend_mode': 'Blend mode',
    'px.blend_normal': 'Normal',
    'px.blend_multiply': 'Multiply',
    'px.blend_screen': 'Screen',
    'px.blend_overlay': 'Overlay',
    'px.outline_btn': '▣ Outline…',
    'px.outline_done': 'Outline applied!',
    'px.sel_copied': 'Selection copied!',
    'px.sel_empty': 'Select an area first.',
    'px.tool.lasso': 'Lasso Selection (Q)',
    'px.tool.replace': 'Color Replace (C) · Shift replaces all',
    'px.tool.gradient': 'Dither Gradient (K)',
    'px.tolerance': 'Tol',
    'px.tolerance_tip': 'Color tolerance (0–100)',
    'px.export_bg_tip': 'Export background: Transparent / Solid (secondary color)',
    'px.export_bg_solid': 'Export background: solid.',
    'px.export_bg_trans': 'Export background: transparent.',
    'px.export_hex': 'Export .hex',
    'px.export_gpl': 'Export .gpl',
    'px.pal_exported': 'Palette exported ({n} colors)!',
    'px.crop_btn': '✂ Crop',
    'px.crop_done': 'Empty borders trimmed!',
    'px.crop_empty': 'Nothing to crop.',
    'px.sel_all': '⊞ All',
    'px.sel_invert': '⇄ Inv. Sel',
    'px.colors_adj': 'Colors',
    'px.hsl_btn': 'Adjust HSL…',
    'px.hsl_title': 'Adjust HSL',
    'px.hsl_h': 'Hue',
    'px.hsl_s': 'Saturation',
    'px.hsl_l': 'Lightness',
    'px.invert_colors': 'Invert',
    'px.grayscale': 'Grayscale',
    'px.outline_title': 'Outline',
    'px.out_color': 'Color',
    'px.out_outside': 'Outside',
    'px.out_inside': 'Inside',
    'px.out_4dir': '4-dir',
    'px.out_8dir': '8-dir',
    'px.out_thick': 'Thickness',
    'px.ref_img': 'Reference',
    'px.ref_load': 'Open reference image',
    'px.ref_clear': 'Clear reference',
    'px.layer_lock': 'Lock layer',
    'px.layer_locked_msg': 'Layer is locked!',
    'px.sel_empty': 'Select an area first.',
    'cfg.home.title': 'Home Screen Order',
    'cfg.home.desc': 'Customize the order of the left sidebar buttons and the Home sections.',
    'cfg.home.sidebar_lbl': 'Sidebar Buttons',
    'cfg.home.sections_lbl': 'Home Sections',
    'cfg.home.reset': '↺ Restore Default Order',

    // Connect Modal
    'conn.title': 'Connect Board',
    'conn.search_ph': 'Search boards...',
    'conn.new_btn': '+ New Board',
    'conn.cancel_btn': 'Cancel',

    // Top bar & Search
    'top.undo': 'Undo (Ctrl+Z)',
    'top.redo': 'Redo (Ctrl+Y)',
    'top.search_tip': 'Search text on board (Ctrl+F)',
    'top.fit': 'Fit',
    'top.fit_tip': 'Center content on screen',
    'top.zoom_tip': 'Click to reset to 100%',

    // Popover: Style
    'style.title': 'Default / Selection Color',
    'style.fill_btn': '🎨 Fill',
    'style.border_btn': '▢ Border',
    'style.custom_col': 'Custom',
    'style.stroke': 'Thickness',
    'style.new_arrows': 'New arrows',
    'style.straight': '╱ Straight',
    'style.curved': '∿ Curved',
    'style.arrow_head': 'Arrowhead',
    'style.def_font': 'Default font',
    'style.font_size': 'Font size',
    'pal.fav5': 'Favorites (5)',
    'pal.fav25': 'Favorites (5×5)',
    'pal.right_edit': 'Right-click edits',
    'pal.recents': 'Recent',

    // Popover: Board & UI
    'menu.board_ui': 'Board & Interface',
    'menu.upload_img': '🖼 Upload Image from PC (or Ctrl+V)',
    'menu.open_settings': '⚙ Settings... (Ctrl+,)',
    'menu.open_shortcuts': '⌨️ Quick Shortcuts (? / F1)',
    'menu.this_board_bg': 'This Board Background',
    'menu.bg_none': '⬛ Solid',
    'menu.bg_dots': '⠿ Dots',
    'menu.bg_grid': '▦ Grid',
    'menu.bg_color': 'Background color',
    'menu.file_export': 'File & Export',
    'menu.link_json': '💾 Link JSON on PC (Auto-Save)',
    'menu.export_json': '⬇️ Export JSON Copy... (Ctrl+S)',
    'menu.download_json': '⬇️ Download JSON Copy (Ctrl+S)',
    'menu.export_hub': '📤 Export Board / Selection... (Ctrl+E)',
'menu.popout': '↗ Open board in new window',
'menu.popout_err': 'Could not open the new window.',
'popout.title': 'Notice — popout window',
'popout.msg1': 'If the same board is open in both windows, the last save wins. Editing the same board on both sides at once is not recommended.',
'popout.msg2': 'Settings changed in the popout window are not saved. Change settings in the main window.',
'popout.dontshow': "Don't show this message again",
'popout.ok': 'Got it',
    'menu.save_template': '✨ Save Board as Template...',
    'menu.clear_board': '🗑 Clear Current Board',
    'ctx.export_frame': '📤 Frame',
    'ctx.export_tip': 'Export Selection / Frame as PNG, PDF, or JSON (Ctrl+E)',
    'menu.clear_confirm': 'Clear all items on this board?',
    'menu.clear_btn': 'Clear',

    // Settings Window
    'cfg.window_title': 'Settings',
    'cfg.nav.general': '📁 General & Files',
    'cfg.nav.board': '🎨 Board & Text',
    'cfg.nav.components': '🧩 Themes & Kanban',
    'cfg.nav.toolbar': '🎛 Toolbar & Folders',
    'cfg.nav.shortcuts': '⌨️ Shortcuts & Mouse',
    'cfg.nav.pixelart': '👾 Pixel Art',
    'cfg.nav.about': 'ℹ️ About & Version',

    'cfg.gen.lang_title': 'Interface Language',
    'cfg.gen.lang_desc': 'Immediately updates menus, Home screen, and dialogs.',
    'cfg.gen.folder_title': 'Boards Save Folder',
    'cfg.gen.folder_desc': 'Directory where your boards are automatically saved.',
    'cfg.gen.change_folder': '📁 Change Folder',
    'cfg.gen.open_folder': '📂 Open in Explorer',
    'cfg.gen.import_json': '📥 Import Board (.wboard / .json)',
  'cfg.bk.title': 'Automatic backups & .wboard files',
  'cfg.bk.desc': 'WarriorBoard keeps up to 3 previous versions of each board (about every 5 min of editing) in .backups, next to your boards.',
  'cfg.bk.restore_btn': '🕘 Restore previous version…',
  'cfg.bk.open_folder': '📂 Open backups folder',
  'cfg.bk.assoc_on': '🔗 Open .wboard on double-click',
  'cfg.bk.assoc_off': '🔗 Remove .wboard association',
  'cfg.bk.title_dlg': 'Restore a version of “{name}”',
  'cfg.bk.empty': 'No backups for this board yet. They appear after a few saved edits.',
  'cfg.bk.restore': 'Restore',
  'cfg.bk.confirm': 'Restore the version from {when}? The current version is backed up first.',
  'cfg.bk.done': 'Version restored.',
  'cfg.bk.close': 'Close',
  'cfg.bk.tag_legacy': 'original (old .json)',
  'cfg.bk.tag_deleted': 'before delete',
  'cfg.bk.tag_restore': 'before restore',
  'cfg.bk.mode_portable': 'Portable mode: config and boards live in the app folder.',
  'cfg.bk.mode_installed': 'Installed mode: config in {root}.',
  'cfg.bk.assoc_ok': 'Double-clicking .wboard opens this app.',
  'cfg.bk.assoc_none': 'Double-click on .wboard is not associated yet.',
  'cfg.bk.assoc_dev': 'Association is only available in WarriorBoard.exe.',
    'cfg.gen.profile_title': 'Preferences Profile',
    'cfg.gen.profile_desc': 'Export or import your favorite colors, themes, default Kanban layout, and shortcuts.',
    'cfg.gen.export_prefs': '⬆️ Export Preferences',
    'cfg.gen.import_prefs': '⬇️ Import Preferences',
    'cfg.gen.recreate_welcome': '✨ Recreate Welcome Board',
    'cfg.gen.prefs_exported': 'Preferences exported!',
    'cfg.gen.prefs_imported': 'Preferences imported and applied!',

    'cfg.brd.def_bg_title': 'New Boards Default',
    'cfg.brd.def_bg_desc': 'Default background color and pattern when creating a new board.',
    'cfg.brd.def_bg_style': 'Default pattern',
    'cfg.brd.def_bg_col': 'Default background color',
    'cfg.brd.apply_cur_board': 'Apply to current board now',
    'cfg.brd.applied_cur': 'Applied to current board!',
    'cfg.brd.widths_title': 'Auto Wrap Max Width',
    'cfg.brd.widths_desc': 'Maximum width (in px) before wrapping lines automatically. Resizing an item manually gives it its own width.',
    'cfg.brd.note_max': 'Sticky Note max width',
    'cfg.brd.text_max': 'Text Box max width',
    'cfg.brd.fav_title': 'Favorite Colors (5×5 Grid)',
    'cfg.brd.fav_desc': 'Click any slot below to change its color. Slots 1–5 appear in the quick Board & Interface row.',
    'cfg.brd.fav_reset': '↺ Restore Default Colors',
    'cfg.brd.fav_top5_hint': '★ Slots 1 to 5 form the quick 5-color row inside the Board & Interface menu.',

    'cfg.cmp.themes_title': 'Color Themes (Table, Checklist & Kanban)',
    'cfg.cmp.themes_desc': 'Pick the initial theme for new components and create/edit custom quick themes.',
    'cfg.cmp.def_table_theme': 'Default Table theme',
    'cfg.cmp.def_check_theme': 'Default Checklist theme',
    'cfg.cmp.classic_default': 'Classic Default (Dark Blue)',
    'cfg.cmp.custom_themes': 'My Custom Themes',
    'cfg.cmp.add_theme': '+ New Color Theme',
    'cfg.cmp.no_custom_themes': 'No custom themes yet. Click "+ New Color Theme" to create one.',
    'cfg.cmp.th_name': 'Name',
    'cfg.cmp.th_bg': 'Background',
    'cfg.cmp.th_bar': 'Header/Bar',
    'cfg.cmp.th_brd': 'Border',
    'cfg.cmp.kb_title': 'Custom Default Kanban',
    'cfg.cmp.kb_desc': 'Configure how every new Kanban starts (colors, column count, column titles, and starter cards).',
    'cfg.cmp.kb_preset_lbl': 'Load color preset:',
    'cfg.cmp.kb_bg': 'Kanban Background',
    'cfg.cmp.kb_bar': 'Top Bar',
    'cfg.cmp.kb_brd': 'Border',
    'cfg.cmp.kb_cols_lbl': 'Initial Columns ({n})',
    'cfg.cmp.kb_add_col': '+ Add Column',
    'cfg.cmp.kb_reset': '↺ Reset Default Kanban',
    'cfg.cmp.kb_col_name_ph': 'Column name...',
    'cfg.cmp.kb_col_cards_ph': 'Starter cards (1 per line, optional)',
    'cfg.cmp.kb_col_head_tip': 'Column header color',
    'cfg.cmp.kb_col_body_tip': 'Column body color',

    'cfg.tb.title': 'Toolbar Order, Folders & Position',
    'cfg.tb.desc': 'Reorder tools, group them into expandable folders, insert dividers, or hide unused buttons.',
    'cfg.tb.dock_pos': 'Main Toolbar Position',
    'cfg.tb.open_live_main': '🎛 Open Floating Editor (Main Toolbar)',
    'cfg.tb.open_live_top': '🎛 Open Floating Editor (Top Bar)',
    'cfg.tb.show_keys_lbl': 'Show shortcut letter on toolbar buttons',
    'cfg.tb.show_keys_desc': 'Displays the quick key (V, H, T, N...) in the corner of each tool button.',

    'cfg.sc.behav_title': 'Navigation, Mouse & Behavior',
    'cfg.sc.trackpad_lbl': 'Trackpad / Laptop Mode',
    'cfg.sc.trackpad_desc': 'Two-finger scroll pans the canvas; pinch or Ctrl+Scroll zooms.',
    'cfg.sc.autoreturn_lbl': 'Auto-return to Select (V) after creating item',
    'cfg.sc.autoreturn_desc': 'Choose which tools switch back to Select automatically after creating an item. E.g. shapes return, pencil stays active.',
    'cfg.ar.shapes': 'Shapes (all)', 'cfg.ar.line': 'Lines', 'cfg.ar.image': 'Pasted / uploaded images',
    'cfg.sc.group_tools': 'Tools', 'cfg.sc.group_shapes': 'Shapes', 'cfg.sc.group_folders': 'Toolbar folders',
    'cfg.sc.zoom_speed_lbl': 'Zoom Speed (Scroll / Pinch)',
    'cfg.sc.bounce_lbl': 'Mouse Anti-Bounce Filter (ms)',
    'cfg.sc.bounce_desc': 'Prevents stray lines if a mouse switch briefly chatters while dragging (0 = off, default = 55ms).',
    'cfg.sc.undo_lbl': 'Undo History Limit (Ctrl+Z)',
    'cfg.sc.keys_title': 'Tool Shortcuts (Keyboard & Mouse)',
    'cfg.sc.keys_desc': 'Click a shortcut badge and press any key, Shift, Alt, F2–F12, or mouse side button (Mouse 4 / Mouse 5). Use ⚡/✋ next to each binding to switch between Toggle (1 press) and Hold-to-Use.',
    'cfg.sc.press_key': 'Key or Mouse...',
    'cfg.sc.mode_toggle': '⚡ Toggle',
    'cfg.sc.mode_hold': '✋ Hold',
    'cfg.sc.mode_toggle_tip': 'Toggle mode: press once to switch tool. Click to change to "Hold-to-Use".',
    'cfg.sc.mode_hold_tip': 'Hold-to-Use mode: uses this tool while held down and returns to your previous tool on release.',
    'cfg.sc.clear_tip': 'Click to record new shortcut · Right-click (or Delete) to clear',
    'cfg.sc.reset_keys': '↺ Restore Default Shortcuts',
    'cfg.sc.open_f1': '⌨️ Open Quick Shortcuts Panel (F1 / ?)',

    'cfg.abt.subtitle': 'High-Performance Infinite Whiteboard for Creation, Study & Projects',
    'cfg.abt.version': 'Version',
    'cfg.abt.engine': 'Graphics Engine',
    'cfg.abt.engine_val': 'HTML5 Canvas 2D + Viewport Culling + Image Mipmaps (WebView2)',
    'cfg.abt.storage': 'Current Data Folder',
    'cfg.abt.logs_title': 'Diagnostics & Local Logs',
    'cfg.abt.logs_desc': 'Unexpected errors are written locally with automatic rotation to app.log (no external telemetry).',
    'cfg.abt.open_log': '📄 Open app.log',
    'cfg.abt.open_log_dir': '📂 Open Log Folder',
    'cfg.abt.license': 'Open-source under the MIT License — Native Windows system fonts and permissive components.',

    // Quick Shortcuts Modal (? / F1)
    'f1.title': '⌨️ Quick Shortcuts & Gestures',
    'f1.sec_tools': 'Tools',
    'f1.sec_edit': 'Editing & Layers',
    'f1.sec_nav': 'Navigation & Board',
    'f1.pan_mouse': 'Pan canvas',
    'f1.pan_mouse_val': 'Space + Drag / Middle Mouse',
    'f1.zoom': 'Zoom at cursor',
    'f1.zoom_val': 'Mouse Wheel (or Ctrl+Scroll in Trackpad Mode)',
    'f1.edit_item': 'Edit text of selected item',
    'f1.dup': 'Duplicate selection',
    'f1.group': 'Group / Ungroup',
    'f1.lock': 'Lock / Unlock item',
    'f1.front_back': 'Bring to front / Send to back',
    'f1.search': 'Search text on board',
    'f1.save': 'Save now / Export JSON',
    'f1.export': 'Export as PNG / PDF / JSON',
    'f1.settings': 'Open Settings',
    'f1.fullscreen': 'Toggle Fullscreen',
    'f1.help': 'Toggle this shortcuts panel',

    // Export Modal (Ctrl+E)
    'exp.title': '📤 Export Board / Selection',
    'exp.scope_lbl': 'Export Area',
    'exp.scope_board': '🗺 Full Board',
    'exp.scope_sel': '🎯 Selection ({n})',
    'exp.scope_frame': '⊞ Frame / Section',
    'exp.frame_pick_lbl': 'Target Frame:',
    'exp.frame_inc_box': 'Show Frame dashed border & title',
    'exp.fmt_lbl': 'File Format',
    'exp.fmt_png': '🖼 PNG (Image)',
    'exp.fmt_pdf': '📄 PDF (High-Res)',
    'exp.fmt_json': '📦 JSON (Backup)',
    'exp.scale_lbl': 'Resolution / Scale (DPI)',
    'exp.scale_1x': '1× Standard',
    'exp.scale_2x': '2× High (HD)',
    'exp.scale_4x': '4× Ultra (Print)',
    'exp.bg_lbl': 'Background',
    'exp.bg_solid': '⬛ Board Color',
    'exp.bg_trans': '🏁 Transparent',
    'exp.inc_grid': 'Include background dots / grid',
    'exp.pad_lbl': 'Outer Padding',
    'exp.pad_none': '0px (Tight)',
    'exp.pad_std': '32px (Standard)',
    'exp.pad_wide': '64px (Wide)',
    'exp.empty_warn': 'No visible items found in the selected area to export.',
    'exp.clamped_note': 'Scale clamped to safe limit ({s}×)',
    'exp.res_preview': 'Estimated output: {w} × {h} px ({n} items)',
    'exp.json_preview': 'Editable WarriorBoard backup ({n} items in area)',
    'exp.cancel_btn': 'Cancel',
    'exp.confirm_btn': '📤 Export Now',
    'exp.exporting_btn': 'Generating file...',
    'exp.toast_png': 'PNG image exported!',
    'exp.toast_pdf': 'PDF document exported!',
    'exp.toast_json': 'JSON backup exported!',
    'exp.err_prefix': 'Export error: ',

    // Templates & Welcome Board
    'tpl.pick_lbl': 'Choose a Template',
    'tpl.custom_lbl': 'My Saved Templates',
    'tpl.custom_sub': 'Custom template saved by you',
    'tpl.save_prompt': 'Template name for this board:',
    'tpl.saved_toast': 'Template "{name}" saved to New Board!',
    'tpl.del_confirm': 'Delete custom template "{name}"?',
    'tpl.deleted_toast': 'Template deleted.',
    'tpl.welcome_created_toast': 'Welcome Board created!'
  }
};

const WB_TOOL_LABELS_EN = {
  select: 'Select',
  hand: 'Pan Canvas',
  text: 'Text',
  note: 'Sticky Note',
  frame: 'Frame / Section',
  checklist: 'Checklist',
  table: 'Table',
  rect: 'Rectangle',
  square: 'Square',
  circle: 'Circle',
  ellipse: 'Ellipse',
  oval: 'Oval / Pill',
  triangle: 'Triangle',
  tri_right: 'Right Triangle',
  tri_left: 'Left Triangle',
  pentagon: 'Pentagon',
  hexagon: 'Hexagon',
  heptagon: 'Heptagon',
  trapezoid: 'Trapezoid',
  parallelogram: 'Parallelogram',
  prism: '3D Prism',
  star: 'Star',
  asterisk: 'Asterisk (*)',
  cross_x: 'X Shape',
  brace_left: 'Left Brace {',
  brace_right: 'Right Brace }',
  arrow_right: 'Block Arrow (Right)',
  arrow_left: 'Block Arrow (Left)',
  arrow_up: 'Block Arrow (Up)',
  arrow_down: 'Block Arrow (Down)',
  arrow_both: 'Block Arrow (Double)',
  line: 'Line (Straight / Bendable)',
  line_curve: 'Curved Line',
  arrow: 'Connector Arrow',
  fixed_link: 'Fixed Glue Link',
  pen: 'Pen / Freehand',
  highlighter: 'Highlighter',
  eraser: 'Eraser',
  kanban: 'Kanban Board',
  calc: 'Calculator',
  style: 'Color & Stroke',
  menu: 'Board & Interface'
};

function getWbLang() {
  if (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && (wbColorPrefs.lang === 'en' || wbColorPrefs.lang === 'pt')) {
    return wbColorPrefs.lang;
  }
  return 'pt';
}

function t(key, vars = null) {
  const lang = getWbLang();
  const dict = WB_I18N[lang] || WB_I18N.pt;
  let str = dict[key] !== undefined ? dict[key] : (WB_I18N.pt[key] !== undefined ? WB_I18N.pt[key] : key);
  if (vars && typeof vars === 'object') {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll('{' + k + '}', String(v));
    }
  }
  return str;
}

const WB_SPECIAL_SHORTCUT_FULL = {
  mouse4: 'Mouse 4',
  mouse5: 'Mouse 5',
  shift: 'Shift',
  alt: 'Alt',
  tab: 'Tab',
  capslock: 'CapsLock',
  backquote: '`',
  minus: '-',
  equal: '=',
  backslash: '\\',
  semicolon: ';',
  quote: "'",
  comma: ',',
  period: '.',
  slash: '/',
  numadd: 'Num+',
  numsub: 'Num-',
  nummul: 'Num*',
  numdiv: 'Num/'
};

const WB_SPECIAL_SHORTCUT_COMPACT = {
  mouse4: 'M4',
  mouse5: 'M5',
  shift: '⇧',
  alt: 'Alt',
  tab: 'Tab',
  capslock: 'Caps',
  backquote: '`',
  minus: '-',
  equal: '=',
  backslash: '\\',
  semicolon: ';',
  quote: "'",
  comma: ',',
  period: '.',
  slash: '/',
  numadd: 'N+',
  numsub: 'N-',
  nummul: 'N*',
  numdiv: 'N/'
};

function normalizeShortcutBaseKey(base) {
  if (!base || typeof base !== 'string') return '';
  const b = base.trim().toLowerCase();
  if (!b) return '';
  if (/^[a-zç0-9]$/.test(b)) return b;
  if (/^f([2-9]|10|12)$/.test(b)) return b;
  if (/^num[0-9]$/.test(b)) return b;
  if (Object.prototype.hasOwnProperty.call(WB_SPECIAL_SHORTCUT_FULL, b)) return b;
  return '';
}

function normalizeShortcutToken(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim().toLowerCase();
  if (!s) return '';
  const parts = s.split('+').map(p => p.trim()).filter(Boolean);
  if (!parts.length) return '';
  const base = normalizeShortcutBaseKey(parts[parts.length - 1]);
  if (!base) return '';
  let hasShift = false, hasAlt = false;
  for (let i = 0; i < parts.length - 1; i++) {
    if (parts[i] === 'shift') hasShift = true;
    else if (parts[i] === 'alt') hasAlt = true;
    else return '';
  }
  if (base === 'shift') hasShift = false;
  if (base === 'alt') hasAlt = false;
  const mods = [];
  if (hasShift) mods.push('shift');
  if (hasAlt) mods.push('alt');
  return [...mods, base].join('+');
}

function extractBaseKeyFromKeyboardEvent(e) {
  if (!e) return '';
  const key = String(e.key || '');
  const code = String(e.code || '');
  if (['Control', 'Meta', 'OS', 'ContextMenu', 'Dead', 'Unidentified'].includes(key)) return '';
  if (key === 'Shift') return 'shift';
  if (key === 'Alt' || key === 'AltGraph') return 'alt';
  if (/^F([2-9]|10|12)$/i.test(key)) return key.toLowerCase();
  if (/^Numpad([0-9])$/.test(code)) return 'num' + code.slice(6);
  if (code === 'NumpadAdd') return 'numadd';
  if (code === 'NumpadSubtract') return 'numsub';
  if (code === 'NumpadMultiply') return 'nummul';
  if (code === 'NumpadDivide') return 'numdiv';
  if (key === 'Tab') return 'tab';
  if (key === 'CapsLock') return 'capslock';
  if (key.length === 1 && /^[a-zç]$/i.test(key)) return key.toLowerCase();
  if (/^Digit([0-9])$/.test(code)) return code.slice(5);
  if (key.length === 1 && /^[0-9]$/.test(key)) return key;
  if (['[', ']', '?', ' '].includes(key)) return '';
  if (key === '-' || code === 'Minus') return 'minus';
  if (key === '=' || code === 'Equal') return 'equal';
  if (key === '\\' || code === 'Backslash') return 'backslash';
  if (key === ';') return 'semicolon';
  if (key === "'") return 'quote';
  if (key === '`') return 'backquote';
  if (key === ',') return 'comma';
  if (key === '.') return 'period';
  if (key === '/') return 'slash';
  return '';
}

function buildShortcutTokenFromKeyEvent(e) {
  const base = extractBaseKeyFromKeyboardEvent(e);
  if (!base) return '';
  if (base === 'shift' || base === 'alt') return base;
  const mods = [];
  if (e.shiftKey) mods.push('shift');
  if (e.altKey) mods.push('alt');
  return [...mods, base].join('+');
}

function buildShortcutTokenFromMouseEvent(e) {
  if (!e || (e.button !== 3 && e.button !== 4)) return '';
  const base = e.button === 3 ? 'mouse4' : 'mouse5';
  const mods = [];
  if (e.shiftKey) mods.push('shift');
  if (e.altKey) mods.push('alt');
  return [...mods, base].join('+');
}

function formatShortcutToken(token, compact = false) {
  const norm = normalizeShortcutToken(token);
  if (!norm) return '';
  const parts = norm.split('+');
  const base = parts[parts.length - 1];
  const hasShift = parts.slice(0, -1).includes('shift');
  const hasAlt = parts.slice(0, -1).includes('alt');

  let baseDisp = '';
  if (compact && WB_SPECIAL_SHORTCUT_COMPACT[base]) baseDisp = WB_SPECIAL_SHORTCUT_COMPACT[base];
  else if (!compact && WB_SPECIAL_SHORTCUT_FULL[base]) baseDisp = WB_SPECIAL_SHORTCUT_FULL[base];
  else if (/^num([0-9])$/.test(base)) baseDisp = (compact ? 'N' : 'Num') + base.slice(3);
  else baseDisp = base.toUpperCase();

  if (compact) {
    let pref = '';
    if (hasShift) pref += '⇧';
    if (hasAlt) pref += 'A+';
    return pref + baseDisp;
  }
  const out = [];
  if (hasShift) out.push('Shift');
  if (hasAlt) out.push('Alt');
  out.push(baseDisp);
  return out.join('+');
}

function getToolShortcutMode(toolId) {
  const modes = (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && wbColorPrefs.toolShortcutModes)
    ? wbColorPrefs.toolShortcutModes
    : null;
  return (modes && modes[toolId] === 'hold') ? 'hold' : 'toggle';
}

function getToolKeyDisplay(toolId) {
  const map = (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && wbColorPrefs.toolShortcuts)
    ? wbColorPrefs.toolShortcuts
    : WB_DEFAULT_SHORTCUTS;
  return formatShortcutToken(map[toolId] || '', false);
}

function getToolKeyCompactDisplay(toolId) {
  const map = (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && wbColorPrefs.toolShortcuts)
    ? wbColorPrefs.toolShortcuts
    : WB_DEFAULT_SHORTCUTS;
  return formatShortcutToken(map[toolId] || '', true);
}

function getLocalizedToolLabel(tid, withKey = true) {
  const lang = getWbLang();
  let base = '';
  if (lang === 'en' && WB_TOOL_LABELS_EN[tid]) {
    base = WB_TOOL_LABELS_EN[tid];
  } else if (typeof TOOL_DEFS !== 'undefined' && TOOL_DEFS[tid]) {
    base = TOOL_DEFS[tid].label.replace(/\s*\([A-Za-z0-9?]\)\s*$/, '');
  } else {
    const fe = (typeof toolbarConfig !== 'undefined' && toolbarConfig && toolbarConfig.entries) ? toolbarConfig.entries.find(x => x.kind === 'group' && x.id === tid) : null;
    base = fe ? ('📁 ' + fe.name) : tid;
  }
  const key = withKey ? getToolKeyDisplay(tid) : '';
  return key ? `${base} (${key})` : base;
}

function applyStaticI18n() {
  document.documentElement.lang = getWbLang() === 'en' ? 'en' : 'pt-BR';
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = t(k);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const k = el.getAttribute('data-i18n-placeholder');
    if (k) el.setAttribute('placeholder', t(k));
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const k = el.getAttribute('data-i18n-title');
    if (k) el.setAttribute('title', t(k));
  });
  if (typeof isDesktopApp !== 'undefined' && isDesktopApp && document.getElementById('downloadJsonBtn')) {
    document.getElementById('downloadJsonBtn').textContent = t('menu.export_json');
  }
}
