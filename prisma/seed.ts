import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { authors, categories, newsArticles } from "../packages/core/src/index";

const connectionString = process.env["DATABASE_URL"];

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.news.deleteMany();
  await prisma.category.deleteMany();
  await prisma.author.deleteMany();

  const authorIdsBySlug = new Map<string, string>();
  const categoryIdsBySlug = new Map<string, string>();

  for (const author of authors) {
    const createdAuthor = await prisma.author.create({
      data: {
        name: author.name,
        slug: author.slug,
        role: author.role,
        bio: author.bio
      }
    });

    authorIdsBySlug.set(author.slug, createdAuthor.id);
  }

  for (const category of categories) {
    const createdCategory = await prisma.category.create({
      data: {
        name: category.name,
        slug: category.slug,
        description: category.description
      }
    });

    categoryIdsBySlug.set(category.slug, createdCategory.id);
  }

  for (const article of newsArticles) {
    const authorId = authorIdsBySlug.get(article.authorSlug);
    const categoryId = categoryIdsBySlug.get(article.categorySlug);

    if (!authorId || !categoryId) {
      throw new Error(`Missing relation for article ${article.slug}`);
    }

    await prisma.news.create({
      data: {
        title: article.title,
        slug: article.slug,
        summary: article.summary,
        body: article.body.join("\n\n"),
        authorId,
        categoryId,
        publishedAt: new Date(article.publishedAt),
        readingTimeMinutes: article.readingTimeMinutes,
        heroImageSrc: article.heroImage.src,
        heroImageAlt: article.heroImage.alt,
        heroImageWidth: article.heroImage.width,
        heroImageHeight: article.heroImage.height,
        heroImageTheme: article.heroImage.theme,
        tags: article.tags,
        priority: article.priority
      }
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
