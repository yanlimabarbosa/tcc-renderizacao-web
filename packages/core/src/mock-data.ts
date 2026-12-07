import type { Author, Category, NetworkProfile, NewsArticle } from "./types";

export const renderingStrategies = [
  {
    slug: "csr",
    label: "Client-Side Rendering",
    description: "Entrega HTML minimo e monta a interface no navegador apos baixar JavaScript."
  },
  {
    slug: "ssr",
    label: "Server-Side Rendering",
    description: "Renderiza HTML no servidor a cada requisicao de pagina."
  },
  {
    slug: "ssg",
    label: "Static Site Generation",
    description: "Gera paginas estaticas no build e serve HTML pronto."
  }
] as const;

export const networkProfiles: NetworkProfile[] = [
  {
    slug: "wifi",
    label: "WiFi",
    downloadMbps: 30,
    uploadMbps: 10,
    latencyMs: 30,
    description: "Banda larga residencial ou corporativa."
  },
  {
    slug: "4g",
    label: "4G",
    downloadMbps: 10,
    uploadMbps: 3,
    latencyMs: 70,
    description: "Acesso movel urbano em condicao regular."
  },
  {
    slug: "4g-lento",
    label: "4G lento",
    downloadMbps: 4,
    uploadMbps: 1,
    latencyMs: 120,
    description: "Acesso movel com sinal intermediario."
  },
  {
    slug: "3g",
    label: "3G",
    downloadMbps: 1.5,
    uploadMbps: 0.75,
    latencyMs: 180,
    description: "Acesso movel limitado por cobertura ou congestionamento."
  },
  {
    slug: "3g-lento",
    label: "3G lento",
    downloadMbps: 0.4,
    uploadMbps: 0.2,
    latencyMs: 350,
    description: "Cenario restrito de baixa conectividade."
  }
];

export const categories: Category[] = [
  {
    name: "Tecnologia",
    slug: "tecnologia",
    description: "Noticias sobre software, infraestrutura digital e inovacao."
  },
  {
    name: "Servicos Publicos",
    slug: "servicos-publicos",
    description: "Cobertura sobre digitalizacao de servicos essenciais."
  },
  {
    name: "Educacao",
    slug: "educacao",
    description: "Iniciativas de ensino, pesquisa e inclusao digital."
  },
  {
    name: "Economia Digital",
    slug: "economia-digital",
    description: "Impactos economicos de plataformas, dados e conectividade."
  }
];

export const authors: Author[] = [
  {
    name: "Marina Andrade",
    slug: "marina-andrade",
    role: "Editora de tecnologia",
    bio: "Jornalista especializada em transformacao digital e experiencia do usuario."
  },
  {
    name: "Rafael Nunes",
    slug: "rafael-nunes",
    role: "Analista de dados",
    bio: "Pesquisa indicadores de conectividade, servicos digitais e desempenho web."
  },
  {
    name: "Beatriz Campos",
    slug: "beatriz-campos",
    role: "Reporter de educacao",
    bio: "Cobre tecnologia educacional, acesso a servicos e inclusao digital."
  }
];

export const newsArticles: NewsArticle[] = [
  {
    title: "Portais leves ganham prioridade em servicos essenciais",
    slug: "portais-leves-servicos-essenciais",
    summary:
      "Equipes publicas revisam paginas de atendimento para reduzir tempo de carregamento em conexoes moveis limitadas.",
    body: [
      "Orgaos publicos que concentram atendimento digital passaram a revisar o peso de suas paginas iniciais para facilitar o acesso por celular. A mudanca envolve reduzir scripts, comprimir imagens e priorizar conteudo textual no primeiro carregamento.",
      "A decisao tambem cria um desafio tecnico: manter a mesma informacao disponivel sem aumentar o consumo de dados. Em cenarios de conectividade restrita, a estrategia de renderizacao adotada pela aplicacao pode alterar o momento em que o usuario enxerga e interage com o conteudo.",
      "Especialistas defendem que portais de alto alcance devem medir indicadores de carregamento, resposta a interacoes e estabilidade visual antes de publicar novas versoes."
    ],
    categorySlug: "servicos-publicos",
    authorSlug: "marina-andrade",
    publishedAt: "2026-04-10T09:00:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/servicos-essenciais.png",
      alt: "Pessoa acessando servico publico digital pelo celular",
      width: 1280,
      height: 720,
      theme: "public"
    },
    tags: ["servicos digitais", "desempenho", "celular"],
    priority: 12
  },
  {
    title: "Laboratorios simulam redes moveis para avaliar experiencia web",
    slug: "laboratorios-simulam-redes-moveis",
    summary:
      "Testes controlados com perfis de WiFi, 4G e 3G ajudam a comparar arquiteturas em situacoes proximas ao uso real.",
    body: [
      "A simulacao de rede se tornou uma etapa comum em laboratorios que avaliam experiencia web. O procedimento permite repetir uma mesma pagina em diferentes velocidades, latencias e niveis de restricao.",
      "O metodo nao substitui testes em campo, mas reduz variacoes externas e permite comparar mudancas de arquitetura com maior controle. Quando o conteudo, o layout e o ambiente sao mantidos, a renderizacao passa a ser a variavel principal do experimento.",
      "Os resultados costumam ser registrados por pagina, estrategia e perfil de rede, formando uma matriz que pode ser analisada por media, mediana e dispersao."
    ],
    categorySlug: "tecnologia",
    authorSlug: "rafael-nunes",
    publishedAt: "2026-04-12T11:30:00.000Z",
    readingTimeMinutes: 5,
    heroImage: {
      src: "/assets/news/testes-rede.png",
      alt: "Painel tecnico com metricas de desempenho web",
      width: 1280,
      height: 720,
      theme: "network"
    },
    tags: ["lighthouse", "web vitals", "rede"],
    priority: 11
  },
  {
    title: "Escolas ampliam acesso a conteudo em plataformas digitais",
    slug: "escolas-ampliam-acesso-conteudo-digital",
    summary:
      "Projetos educacionais procuram reduzir barreiras de acesso para estudantes que dependem exclusivamente do celular.",
    body: [
      "Instituicoes de ensino passaram a revisar plataformas de leitura, atividades e comunicados para atender estudantes que acessam conteudo apenas pelo telefone celular.",
      "A experiencia em baixa conectividade afeta a continuidade das atividades, principalmente quando paginas dependem de muitos recursos para exibir informacao simples. Conteudos textuais, listas e detalhes de atividades precisam aparecer rapidamente mesmo em redes instaveis.",
      "Equipes tecnicas avaliam estrategias de cache, imagens responsivas e renderizacao inicial para tornar o acesso mais previsivel."
    ],
    categorySlug: "educacao",
    authorSlug: "beatriz-campos",
    publishedAt: "2026-04-14T08:45:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/educacao-digital.png",
      alt: "Estudante lendo conteudo educacional em um smartphone",
      width: 1280,
      height: 720,
      theme: "education"
    },
    tags: ["educacao", "inclusao digital", "mobile"],
    priority: 10
  },
  {
    title: "Comercio local investe em paginas mais rapidas",
    slug: "comercio-local-paginas-rapidas",
    summary:
      "Pequenos negocios buscam reduzir abandono em catalogos digitais ao diminuir arquivos transferidos no carregamento inicial.",
    body: [
      "Catalogos digitais de pequenos comercios dependem de paginas simples, atualizadas e rapidas para manter clientes em conexoes moveis. A lentidao no carregamento pode impedir a visualizacao de produtos, horarios e meios de contato.",
      "A adocao de paginas estaticas ou renderizadas no servidor e avaliada quando o conteudo nao exige alta personalizacao. Ja aplicacoes com filtros e interacoes frequentes precisam equilibrar carregamento inicial e comportamento no navegador.",
      "A decisao tecnica depende do tipo de conteudo, da frequencia de atualizacao e do perfil de acesso do publico."
    ],
    categorySlug: "economia-digital",
    authorSlug: "marina-andrade",
    publishedAt: "2026-04-16T13:20:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/comercio-local.png",
      alt: "Loja pequena acompanhando pedidos por uma tela",
      width: 1280,
      height: 720,
      theme: "commerce"
    },
    tags: ["e-commerce", "pequenos negocios", "performance"],
    priority: 9
  },
  {
    title: "Indicadores de interatividade entram no centro das auditorias",
    slug: "indicadores-interatividade-auditorias",
    summary:
      "Medidas de resposta a interacoes ajudam a explicar quando uma pagina parece carregada, mas ainda nao responde bem.",
    body: [
      "Equipes de produto passaram a diferenciar carregamento visual e capacidade real de interacao. Uma pagina pode exibir conteudo rapidamente, mas ainda bloquear cliques, busca ou navegacao por causa da execucao de JavaScript.",
      "Metricas de responsividade ajudam a identificar esse intervalo. Em testes de laboratorio, o tempo de bloqueio da thread principal complementa a leitura de indicadores de experiencia observados pelo navegador.",
      "A analise conjunta de carregamento, interatividade e estabilidade visual oferece uma visao mais completa da experiencia percebida pelo usuario."
    ],
    categorySlug: "tecnologia",
    authorSlug: "rafael-nunes",
    publishedAt: "2026-04-18T10:10:00.000Z",
    readingTimeMinutes: 5,
    heroImage: {
      src: "/assets/news/interatividade.png",
      alt: "Interface web com marcador de resposta a clique",
      width: 1280,
      height: 720,
      theme: "metrics"
    },
    tags: ["inp", "tbt", "javascript"],
    priority: 8
  },
  {
    title: "Aplicativos web buscam estabilidade visual em telas pequenas",
    slug: "aplicativos-web-estabilidade-visual",
    summary:
      "Mudancas inesperadas de layout prejudicam leitura e navegacao, especialmente em aparelhos de menor resolucao.",
    body: [
      "A estabilidade visual se tornou um criterio importante para paginas acessadas em telas pequenas. Banners, imagens sem tamanho definido e componentes carregados tardiamente podem deslocar textos e botoes durante a leitura.",
      "Em redes lentas, esse efeito tende a ser percebido com mais frequencia porque recursos chegam em tempos diferentes. Definir dimensoes estaveis para midias e reservar espaco para conteudo dinamico reduz deslocamentos inesperados.",
      "O controle desse indicador e relevante para comparar estrategias de renderizacao sem confundir arquitetura com falhas de layout."
    ],
    categorySlug: "tecnologia",
    authorSlug: "beatriz-campos",
    publishedAt: "2026-04-20T15:40:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/layout-estavel.png",
      alt: "Pagina responsiva exibida em telas de tamanhos diferentes",
      width: 1280,
      height: 720,
      theme: "layout"
    },
    tags: ["cls", "layout", "mobile"],
    priority: 7
  },
  {
    title: "Centros de atendimento reduzem etapas em jornadas digitais",
    slug: "centros-atendimento-jornadas-digitais",
    summary:
      "Servicos de agendamento e consulta adotam fluxos mais curtos para funcionar melhor em aparelhos de entrada.",
    body: [
      "Servicos de atendimento digital revisam fluxos para reduzir telas, dependencias externas e formularios longos. A meta e permitir que consultas e agendamentos funcionem de forma previsivel em celulares simples.",
      "A reducao de etapas diminui a chance de abandono, mas tambem exige que cada pagina entregue rapidamente as informacoes principais. O equilibrio entre dados carregados no servidor e dados carregados no cliente afeta essa jornada.",
      "A avaliacao de desempenho por pagina ajuda a identificar quais trechos do fluxo precisam de otimizacao prioritaria."
    ],
    categorySlug: "servicos-publicos",
    authorSlug: "marina-andrade",
    publishedAt: "2026-04-22T09:15:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/atendimento-digital.png",
      alt: "Tela de agendamento digital em um celular",
      width: 1280,
      height: 720,
      theme: "public"
    },
    tags: ["atendimento", "ux", "servicos"],
    priority: 6
  },
  {
    title: "Dados de acesso orientam priorizacao de conteudo",
    slug: "dados-acesso-priorizacao-conteudo",
    summary:
      "Analises de comportamento ajudam equipes a decidir quais informacoes devem aparecer primeiro em paginas lentas.",
    body: [
      "A leitura de dados de acesso permite identificar quais secoes sao mais procuradas por usuarios em dispositivos moveis. Essa informacao orienta a organizacao do conteudo acima da dobra e a ordem de carregamento dos componentes.",
      "Em uma pagina de noticias, titulo, resumo, categoria e chamada principal costumam ter prioridade sobre recursos secundarios. Esse criterio facilita a comparacao entre versoes porque define um mesmo conteudo principal a ser medido.",
      "A decisao tambem impacta o maior elemento visivel, indicador usado para avaliar o carregamento percebido pelo usuario."
    ],
    categorySlug: "economia-digital",
    authorSlug: "rafael-nunes",
    publishedAt: "2026-04-24T12:00:00.000Z",
    readingTimeMinutes: 3,
    heroImage: {
      src: "/assets/news/dados-acesso.png",
      alt: "Grafico de acessos em painel analitico",
      width: 1280,
      height: 720,
      theme: "metrics"
    },
    tags: ["analytics", "conteudo", "lcp"],
    priority: 5
  },
  {
    title: "Universidades discutem experimentos reprodutiveis em software",
    slug: "universidades-experimentos-reprodutiveis-software",
    summary:
      "Pesquisas aplicadas reforcam a necessidade de controlar variaveis e registrar ambientes de teste.",
    body: [
      "Grupos de pesquisa em Engenharia de Software destacam que experimentos comparativos precisam explicitar variaveis independentes, dependentes e controladas. Sem esse registro, diferencas observadas podem ser atribuidas a fatores errados.",
      "No caso de aplicacoes web, conteudo, banco, imagens, dispositivo, navegador e perfis de rede devem permanecer constantes quando a pergunta de pesquisa envolve renderizacao.",
      "A reprodutibilidade tambem depende de seed de dados, scripts de execucao e armazenamento dos resultados brutos."
    ],
    categorySlug: "educacao",
    authorSlug: "beatriz-campos",
    publishedAt: "2026-04-26T16:10:00.000Z",
    readingTimeMinutes: 5,
    heroImage: {
      src: "/assets/news/experimento-software.png",
      alt: "Pesquisadores analisando resultados de experimento em software",
      width: 1280,
      height: 720,
      theme: "network"
    },
    tags: ["pesquisa", "experimento", "reprodutibilidade"],
    priority: 4
  },
  {
    title: "Busca em portais precisa equilibrar velocidade e completude",
    slug: "busca-portais-velocidade-completude",
    summary:
      "Filtros textuais e por categoria podem ser implementados de maneiras diferentes sem alterar o conteudo final exibido.",
    body: [
      "A busca e um recurso comum em portais de noticias, mas pode influenciar o desempenho dependendo de onde a filtragem e realizada. Consultas no cliente reduzem requisicoes posteriores, enquanto consultas no servidor podem entregar resultados iniciais mais enxutos.",
      "Em comparacoes entre estrategias de renderizacao, o recurso deve manter o mesmo comportamento funcional para todos os usuarios. A diferenca analisada deve ser o caminho tecnico ate o conteudo, nao a quantidade ou a qualidade dos resultados.",
      "Por isso, filtros por texto e categoria precisam seguir a mesma regra de correspondencia nas versoes avaliadas."
    ],
    categorySlug: "tecnologia",
    authorSlug: "marina-andrade",
    publishedAt: "2026-04-28T14:25:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/busca-portais.png",
      alt: "Campo de busca em portal de noticias",
      width: 1280,
      height: 720,
      theme: "metrics"
    },
    tags: ["busca", "filtros", "api"],
    priority: 3
  },
  {
    title: "Midias responsivas reduzem custo de carregamento",
    slug: "midias-responsivas-custo-carregamento",
    summary:
      "Imagens dimensionadas por contexto evitam transferencia desnecessaria em celulares e redes lentas.",
    body: [
      "Imagens grandes podem dominar o total de dados transferidos por uma pagina. Em portais de conteudo, esse custo aparece tanto na listagem quanto na pagina de detalhe.",
      "Tecnicas de midia responsiva permitem servir arquivos em dimensoes adequadas ao dispositivo. Isso reduz consumo de dados sem remover elementos visuais importantes para a compreensao do conteudo.",
      "Para um experimento comparativo, os mesmos tamanhos e pesos de imagem devem ser usados nas tres versoes para que a diferenca de desempenho reflita a renderizacao."
    ],
    categorySlug: "economia-digital",
    authorSlug: "rafael-nunes",
    publishedAt: "2026-05-01T08:30:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/midias-responsivas.png",
      alt: "Imagem adaptada para telas desktop e mobile",
      width: 1280,
      height: 720,
      theme: "layout"
    },
    tags: ["imagens", "responsividade", "dados transferidos"],
    priority: 2
  },
  {
    title: "Equipes planejam coleta automatizada de metricas web",
    slug: "equipes-planejam-coleta-automatizada-metricas-web",
    summary:
      "Rotinas automatizadas reduzem erro manual e permitem repetir medicoes por pagina, estrategia e perfil de rede.",
    body: [
      "A coleta automatizada de metricas cria um historico consistente de execucoes e facilita a comparacao entre versoes. Cada resultado precisa registrar data, pagina, estrategia, perfil de rede e ferramenta utilizada.",
      "A repeticao de execucoes ajuda a reduzir o peso de variacoes pontuais do ambiente. Depois da coleta, medias e medianas oferecem uma leitura inicial da diferenca entre estrategias.",
      "O armazenamento dos resultados brutos tambem permite auditoria posterior e revisao das conclusoes apresentadas no trabalho."
    ],
    categorySlug: "tecnologia",
    authorSlug: "beatriz-campos",
    publishedAt: "2026-05-03T10:50:00.000Z",
    readingTimeMinutes: 4,
    heroImage: {
      src: "/assets/news/coleta-metricas.png",
      alt: "Terminal exibindo execucoes automatizadas de testes web",
      width: 1280,
      height: 720,
      theme: "network"
    },
    tags: ["metricas", "automacao", "resultados"],
    priority: 1
  }
];
