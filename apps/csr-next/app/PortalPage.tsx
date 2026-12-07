import type { FormEvent, MouseEvent, ReactNode } from "react";
import Image from "next/image";
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Database,
  Gauge,
  Layers3,
  RadioTower,
  Search,
  Signal,
  Wifi
} from "lucide-react";
import type { CategoryWithCount, NewsArticleDetails, NewsListItem } from "@tcc-rendering/core";
import { networkProfiles, performanceMetrics, renderingStrategies } from "@tcc-rendering/core";
import {
  getArticleHref,
  getCategoryHref,
  getSearchHref,
  type PortalSnapshot,
  type PortalView
} from "./routing";
import { InteractionProbe } from "./InteractionProbe";

const optimizedAssets = process.env.NEXT_PUBLIC_TCC_OPTIMIZED === "1";

export interface PortalStrategy {
  code: "CSR" | "SSR" | "SSG";
  label: string;
  description: string;
}

type NavigateHandler = ((href: string) => void) | undefined;
type SearchHandler = ((query: string) => void) | undefined;

interface PortalPageProps extends PortalSnapshot {
  strategy: PortalStrategy;
  onNavigate?: NavigateHandler;
  onSearch?: SearchHandler;
}

interface SmartLinkProps {
  href: string;
  className?: string | undefined;
  children: ReactNode;
  title?: string | undefined;
  dataTccArticle?: string | undefined;
  dataTccBrand?: string | undefined;
  dataTccCategory?: string | undefined;
  onNavigate?: NavigateHandler;
}

function SmartLink({
  href,
  className,
  children,
  title,
  dataTccArticle,
  dataTccBrand,
  dataTccCategory,
  onNavigate
}: SmartLinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!onNavigate || event.defaultPrevented || event.button !== 0) {
      return;
    }

    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) {
      return;
    }

    event.preventDefault();
    onNavigate(href);
  }

  return (
    <a
      href={href}
      className={className}
      title={title}
      data-tcc-article={dataTccArticle}
      data-tcc-brand={dataTccBrand}
      data-tcc-category={dataTccCategory}
      onClick={onNavigate ? handleClick : undefined}
    >
      {children}
    </a>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(value));
}

function getCategoryName(categories: CategoryWithCount[], slug: string) {
  return categories.find((category) => category.slug === slug)?.name ?? "Todas";
}

function SearchForm({
  defaultQuery,
  onSearch
}: {
  defaultQuery: string;
  onSearch?: SearchHandler;
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!onSearch) {
      return;
    }

    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    onSearch(String(formData.get("q") ?? ""));
  }

  return (
    <form
      className="search-form"
      action="/buscar"
      method="get"
      data-tcc-search-form="true"
      onSubmit={onSearch ? handleSubmit : undefined}
    >
      <Search aria-hidden="true" size={18} />
      <input name="q" type="search" placeholder="Buscar noticias" defaultValue={defaultQuery} data-tcc-search-input="true" />
      <button type="submit" aria-label="Buscar" title="Buscar" data-tcc-search-submit="true">
        <ArrowUpRight aria-hidden="true" size={18} />
      </button>
    </form>
  );
}

function ArticleImage({ article, eager = false }: { article: NewsListItem | NewsArticleDetails; eager?: boolean }) {
  const imageProps = {
    src: article.heroImage.src,
    alt: article.heroImage.alt,
    width: article.heroImage.width,
    height: article.heroImage.height,
    sizes: "(max-width: 760px) 100vw, (max-width: 1180px) 50vw, 620px"
  };

  return (
    <div className={`image-frame image-frame--${article.heroImage.theme}`}>
      {optimizedAssets ? (
        <Image {...imageProps} priority={eager} />
      ) : (
        <img {...imageProps} loading={eager ? "eager" : "lazy"} />
      )}
    </div>
  );
}

function ArticleMeta({ article }: { article: NewsListItem | NewsArticleDetails }) {
  return (
    <div className="article-meta">
      <span>{article.category.name}</span>
      <span>{formatDate(article.publishedAt)}</span>
      <span>{article.readingTimeMinutes} min</span>
    </div>
  );
}

function NewsCard({
  article,
  onNavigate,
  compact = false
}: {
  article: NewsListItem;
  onNavigate?: NavigateHandler;
  compact?: boolean | undefined;
}) {
  const href = getArticleHref(article.slug);

  return (
    <article className={compact ? "news-card news-card--compact" : "news-card"}>
      {!compact && <ArticleImage article={article} />}
      <div>
        <ArticleMeta article={article} />
        <h3>
          <SmartLink href={href} dataTccArticle={article.slug} onNavigate={onNavigate}>
            {article.title}
          </SmartLink>
        </h3>
        {!compact && <p>{article.summary}</p>}
      </div>
    </article>
  );
}

function CategoryRail({
  categories,
  activeSlug,
  onNavigate
}: {
  categories: CategoryWithCount[];
  activeSlug: string;
  onNavigate?: NavigateHandler;
}) {
  return (
    <nav className="category-rail" aria-label="Categorias">
      <SmartLink href="/" className={!activeSlug ? "is-active" : undefined} dataTccCategory="all" onNavigate={onNavigate}>
        Todas
      </SmartLink>
      {categories.map((category) => (
        <SmartLink
          key={category.slug}
          href={getCategoryHref(category.slug)}
          className={activeSlug === category.slug ? "is-active" : undefined}
          dataTccCategory={category.slug}
          onNavigate={onNavigate}
        >
          {category.name}
          <span>{category.articleCount}</span>
        </SmartLink>
      ))}
    </nav>
  );
}

function StrategyStrip({ strategy }: { strategy: PortalStrategy }) {
  return (
    <aside className="strategy-strip" aria-label="Estrategia em execucao">
      <div>
        <span>Render</span>
        <strong>{strategy.code}</strong>
      </div>
      <p>{strategy.description}</p>
      <ul>
        {renderingStrategies.map((item) => (
          <li key={item.slug} className={item.label === strategy.label ? "is-current" : undefined}>
            <Layers3 size={14} aria-hidden="true" />
            {item.label}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function MetricsRail() {
  return (
    <section className="metrics-rail" aria-label="Metricas do experimento">
      {performanceMetrics.slice(0, 6).map((metric) => (
        <div key={metric.key}>
          <Gauge size={16} aria-hidden="true" />
          <strong>{metric.key.toUpperCase()}</strong>
          <span>{metric.unit}</span>
        </div>
      ))}
    </section>
  );
}

function NetworkRail() {
  return (
    <section className="network-rail" aria-label="Perfis de rede">
      {networkProfiles.map((profile) => (
        <div key={profile.slug}>
          <Wifi size={15} aria-hidden="true" />
          <strong>{profile.label}</strong>
          <span>{profile.downloadMbps} Mbps</span>
        </div>
      ))}
    </section>
  );
}

function HomeView({
  articles,
  featured,
  categories,
  categorySlug,
  query,
  strategy,
  onNavigate,
  onSearch
}: {
  articles: NewsListItem[];
  featured: NewsListItem[];
  categories: CategoryWithCount[];
  categorySlug: string;
  query: string;
  strategy: PortalStrategy;
  onNavigate?: NavigateHandler;
  onSearch?: SearchHandler;
}) {
  const lead = articles[0] ?? featured[0];
  const secondary = articles.slice(1, 5);

  return (
    <>
      <section className="front-grid" aria-label="Capa" data-tcc-view="home">
        <div className="edition-mark">
          <Signal size={18} aria-hidden="true" />
          <span>Baixa conectividade</span>
        </div>
        <div className="lead-story">
          {lead && (
            <>
              <ArticleImage article={lead} eager />
              <ArticleMeta article={lead} />
              <h1>
                <SmartLink href={getArticleHref(lead.slug)} onNavigate={onNavigate}>
                  {lead.title}
                </SmartLink>
              </h1>
              <p>{lead.summary}</p>
            </>
          )}
        </div>
        <div className="front-panel">
          <StrategyStrip strategy={strategy} />
          <SearchForm defaultQuery={query} onSearch={onSearch} />
          <CategoryRail categories={categories} activeSlug={categorySlug} onNavigate={onNavigate} />
        </div>
      </section>

      <MetricsRail />

      <section className="section-band">
        <div className="section-title">
          <span>{categorySlug ? getCategoryName(categories, categorySlug) : "Linha editorial"}</span>
          <strong>{articles.length} publicacoes</strong>
        </div>
        <div className="story-grid">
          {secondary.map((article) => (
            <NewsCard key={article.slug} article={article} onNavigate={onNavigate} />
          ))}
        </div>
      </section>
    </>
  );
}

function SearchView({
  articles,
  query,
  onNavigate,
  onSearch
}: {
  articles: NewsListItem[];
  query: string;
  onNavigate?: NavigateHandler;
  onSearch?: SearchHandler;
}) {
  return (
    <section className="search-layout" data-tcc-view="search">
      <div className="search-heading">
        <div className="edition-mark">
          <Search size={18} aria-hidden="true" />
          <span>Busca</span>
        </div>
        <h1>{query ? `Resultados para "${query}"` : "Arquivo editorial"}</h1>
        <SearchForm defaultQuery={query} onSearch={onSearch} />
      </div>
      <div className="story-list" data-tcc-story-list="true">
        {articles.map((article) => (
          <NewsCard key={article.slug} article={article} onNavigate={onNavigate} compact />
        ))}
      </div>
    </section>
  );
}

function DetailView({
  article,
  latest,
  onNavigate
}: {
  article: NewsArticleDetails | null;
  latest: NewsListItem[];
  onNavigate?: NavigateHandler;
}) {
  if (!article) {
    return (
      <section className="missing-state">
        <RadioTower size={32} aria-hidden="true" />
        <h1>Noticia nao encontrada</h1>
        <SmartLink href="/" onNavigate={onNavigate}>
          Voltar para a capa
        </SmartLink>
      </section>
    );
  }

  return (
    <article className="article-layout" data-tcc-view="detail" data-tcc-article-layout="true">
      <header className="article-header">
        <ArticleMeta article={article} />
        <h1>{article.title}</h1>
        <p>{article.summary}</p>
      </header>
      <ArticleImage article={article} eager />
      <div className="article-body">
        <div className="article-copy">
          {article.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <aside className="article-aside" aria-label="Mais recentes">
          <h2>Mais recentes</h2>
          {latest.map((item) => (
            <NewsCard key={item.slug} article={item} onNavigate={onNavigate} compact />
          ))}
        </aside>
      </div>
    </article>
  );
}

export function PortalPage({
  view,
  query,
  categorySlug,
  categories,
  articles,
  featured,
  latest,
  article,
  strategy,
  onNavigate,
  onSearch
}: PortalPageProps) {
  const activeViewLabel: Record<PortalView, string> = {
    home: "Capa",
    detail: "Leitura",
    search: "Busca"
  };

  return (
    <div className="portal-shell" data-tcc-render="client" data-tcc-strategy={strategy.code.toLowerCase()}>
      <header className="site-header">
        <SmartLink href="/" className="brand" dataTccBrand="true" onNavigate={onNavigate}>
          <Database size={22} aria-hidden="true" />
          <span>Baixa Rede</span>
        </SmartLink>
        <div className="header-meta">
          <span>{activeViewLabel[view]}</span>
          <InteractionProbe code={strategy.code} label={strategy.label} />
        </div>
      </header>

      <main>
        {view === "home" && (
          <HomeView
            articles={articles}
            featured={featured}
            categories={categories}
            categorySlug={categorySlug}
            query={query}
            strategy={strategy}
            onNavigate={onNavigate}
            onSearch={onSearch}
          />
        )}
        {view === "search" && (
          <SearchView articles={articles} query={query} onNavigate={onNavigate} onSearch={onSearch} />
        )}
        {view === "detail" && <DetailView article={article} latest={latest} onNavigate={onNavigate} />}
      </main>

      <NetworkRail />

      <footer className="site-footer">
        <span>
          <Activity size={15} aria-hidden="true" />
          Matriz experimental
        </span>
        <span>
          <CalendarDays size={15} aria-hidden="true" />
          2026.1
        </span>
        <span>
          <Clock3 size={15} aria-hidden="true" />
          5 execucoes por cenario
        </span>
      </footer>
    </div>
  );
}

export function PortalLoading({ strategy, error }: { strategy: PortalStrategy; error?: string | null }) {
  return (
    <div className="portal-shell" data-tcc-render="client-loading" data-tcc-strategy={strategy.code.toLowerCase()}>
      <header className="site-header">
        <a href="/" className="brand">
          <Database size={22} aria-hidden="true" />
          <span>Baixa Rede</span>
        </a>
        <div className="header-meta">
          <span>Carregando</span>
          <InteractionProbe code={strategy.code} label={strategy.label} />
        </div>
      </header>
      <main>
        <section className="loading-state">
          <div className="edition-mark">
            <RadioTower size={18} aria-hidden="true" />
            <span>{strategy.label}</span>
          </div>
          <h1>{error ? "Falha ao carregar a API" : "Carregando conteudo pela API"}</h1>
          <p>{error ?? strategy.description}</p>
        </section>
      </main>
    </div>
  );
}
