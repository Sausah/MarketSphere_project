import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { RedisAppCache, type AppCache } from './lib/cache.js';
import { createPrismaMarketplaceDb, type MarketplaceDb } from './lib/db.js';
import {
  HttpAiAssistantClient,
  HttpAiSearchClient,
  type AiAssistantClient,
  type AiSearchClient,
} from './lib/aiClient.js';
import { BullMqJobQueue, type MarketplaceJobQueue } from './lib/queue.js';
import { openApiSpec } from './lib/swagger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiter, type RateLimitStore } from './middleware/rateLimit.js';
import { requestLogger } from './middleware/requestLogger.js';
import { createAnalyticsRouter } from './routes/analytics.js';
import { createAssistantRouter } from './routes/assistant.js';
import { createAuthRouter } from './routes/auth.js';
import { createCartRouter } from './routes/cart.js';
import { createCatalogRouter } from './routes/catalog.js';
import { createDisputeRouter } from './routes/disputes.js';
import { createHealthRouter, type HealthRouterDeps } from './routes/health.js';
import { createOrderRouter } from './routes/orders.js';
import { createPaymentRouter } from './routes/payments.js';
import { createReviewRouter } from './routes/reviews.js';
import { createSearchRouter } from './routes/search.js';
import { createSellerRouter } from './routes/sellers.js';
import { AnalyticsService } from './services/analytics.service.js';
import { AssistantService } from './services/assistant.service.js';
import { AuthService } from './services/auth.service.js';
import { CartService } from './services/cart.service.js';
import { CatalogService } from './services/catalog.service.js';
import { DisputeService } from './services/dispute.service.js';
import { OrderService } from './services/order.service.js';
import { PaymentService } from './services/payment.service.js';
import { ReviewService } from './services/review.service.js';
import { SearchService } from './services/search.service.js';
import { SellerService } from './services/seller.service.js';

export interface CreateAppOptions {
  healthDeps?: HealthRouterDeps;
  db?: MarketplaceDb;
  queue?: MarketplaceJobQueue;
  cache?: AppCache;
  aiClient?: AiSearchClient;
  assistantClient?: AiAssistantClient;
  authRateLimit?: { windowMs: number; max: number; store?: RateLimitStore };
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  const db = options.db ?? createPrismaMarketplaceDb();
  const queue = options.queue ?? new BullMqJobQueue();
  const cache = options.cache ?? new RedisAppCache();
  const aiClient = options.aiClient ?? new HttpAiSearchClient();
  const assistantClient = options.assistantClient ?? new HttpAiAssistantClient();
  const authService = new AuthService(db);
  const sellerService = new SellerService(db);
  const catalogService = new CatalogService(db, cache);
  const cartService = new CartService(db);
  const orderService = new OrderService(db, queue);
  const paymentService = new PaymentService(db);
  const reviewService = new ReviewService(db, queue);
  const searchService = new SearchService(db, aiClient);
  const assistantService = new AssistantService(db, assistantClient);
  const analyticsService = new AnalyticsService(db);
  const disputeService = new DisputeService(db);

  const authRateLimiter = createRateLimiter({
    windowMs: options.authRateLimit?.windowMs ?? 60_000,
    max: options.authRateLimit?.max ?? (env.NODE_ENV === 'production' ? 30 : 200),
    keyPrefix: 'auth',
    ...(options.authRateLimit?.store ? { store: options.authRateLimit.store } : {}),
  });

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  app.use(requestLogger);

  app.use(createHealthRouter(options.healthDeps));
  app.use('/api/v1/auth/login', authRateLimiter);
  app.use('/api/v1/auth/register', authRateLimiter);
  app.use('/api/v1/auth', createAuthRouter(authService));
  app.use('/api/v1', createSellerRouter(sellerService));
  app.use('/api/v1', createCatalogRouter(catalogService));
  app.use('/api/v1', createCartRouter(cartService));
  app.use('/api/v1', createOrderRouter(orderService));
  app.use('/api/v1', createPaymentRouter(paymentService));
  app.use('/api/v1', createReviewRouter(reviewService));
  app.use('/api/v1', createSearchRouter(searchService));
  app.use('/api/v1', createAssistantRouter(assistantService));
  app.use('/api/v1', createAnalyticsRouter(analyticsService));
  app.use('/api/v1', createDisputeRouter(disputeService));

  app.get('/docs.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
