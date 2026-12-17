export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'MarketSphere API',
    version: '0.3.0',
    description:
      'Multi-vendor e-commerce marketplace REST API. Includes health probes, JWT auth/RBAC, seller onboarding, and multi-vendor product catalog & inventory management.',
  },
  servers: [
    {
      url: 'http://localhost:4000',
      description: 'Local development server',
    },
  ],
  tags: [
    { name: 'System', description: 'Liveness, readiness, and diagnostics endpoints' },
    { name: 'Auth', description: 'Registration, login, JWT rotation, and profile endpoints' },
    { name: 'Sellers', description: 'Seller onboarding and seller-owned profile management' },
    { name: 'Catalog', description: 'Categories, storefront catalog, and inventory management' },
    {
      name: 'Orders',
      description: 'Shopping cart, idempotent checkout, and multi-vendor fulfillment',
    },
    { name: 'Payments', description: 'Sandbox payment intents, HMAC webhooks, and seller payouts' },
    { name: 'Reviews', description: 'Verified product reviews, rating summaries, and moderation' },
    { name: 'AI Assistant', description: 'LangGraph assistant with human-in-the-loop approvals' },
    { name: 'Admin', description: 'Admin-only marketplace governance endpoints' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Liveness probe',
        responses: {
          '200': {
            description: 'Service is alive',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthCheckResponse' },
              },
            },
          },
        },
      },
    },
    '/ready': {
      get: {
        tags: ['System'],
        summary: 'Readiness probe',
        responses: {
          '200': {
            description: 'All required dependencies are reachable',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ReadinessCheckResponse' },
              },
            },
          },
          '503': {
            description: 'One or more dependencies are unavailable',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ReadinessCheckResponse' },
              },
            },
          },
        },
      },
    },
    '/api/v1/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a buyer or seller account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RegisterRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Account created with access and refresh tokens',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          '400': { description: 'Validation error' },
          '409': { description: 'Email already registered' },
        },
      },
    },
    '/api/v1/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate and receive JWT tokens',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Authenticated',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue a fresh token pair',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RefreshTokenRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Token pair rotated',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthResponse' },
              },
            },
          },
          '401': { description: 'Invalid, expired, or reused refresh token' },
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke a refresh token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RefreshTokenRequest' },
            },
          },
        },
        responses: {
          '204': { description: 'Refresh token revoked' },
        },
      },
    },
    '/api/v1/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Current authenticated user' },
          '401': { description: 'Missing or invalid access token' },
        },
      },
    },
    '/api/v1/sellers/onboard': {
      post: {
        tags: ['Sellers'],
        summary: 'Onboard authenticated user as a seller',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/OnboardSellerRequest' },
            },
          },
        },
        responses: {
          '201': { description: 'Seller profile created in PENDING status' },
          '403': { description: 'Forbidden for ADMIN accounts' },
          '409': { description: 'Seller profile or slug already exists' },
        },
      },
    },
    '/api/v1/sellers/me': {
      get: {
        tags: ['Sellers'],
        summary: 'Get authenticated seller profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Seller profile' },
          '403': { description: 'Insufficient role' },
          '404': { description: 'Seller profile not found' },
        },
      },
      patch: {
        tags: ['Sellers'],
        summary: 'Update authenticated seller profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Seller profile updated' },
          '403': { description: 'Insufficient role' },
          '404': { description: 'Seller profile not found' },
        },
      },
    },
    '/api/v1/admin/sellers': {
      get: {
        tags: ['Admin'],
        summary: 'List seller profiles (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'status',
            in: 'query',
            required: false,
            schema: { type: 'string', enum: ['PENDING', 'APPROVED', 'SUSPENDED'] },
          },
        ],
        responses: {
          '200': { description: 'Seller list' },
          '403': { description: 'Requires ADMIN role' },
        },
      },
    },
    '/api/v1/admin/sellers/{sellerId}/status': {
      patch: {
        tags: ['Admin'],
        summary: 'Approve or suspend a seller (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'sellerId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['APPROVED', 'SUSPENDED'] },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Seller status updated' },
          '403': { description: 'Requires ADMIN role' },
          '404': { description: 'Seller not found' },
        },
      },
    },
    '/api/v1/categories': {
      get: {
        tags: ['Catalog'],
        summary: 'List marketplace categories',
        responses: { '200': { description: 'Categories list' } },
      },
    },
    '/api/v1/admin/categories': {
      post: {
        tags: ['Admin', 'Catalog'],
        summary: 'Create a category (Admin only)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Category created' },
          '403': { description: 'Requires ADMIN role' },
          '409': { description: 'Category slug exists' },
        },
      },
    },
    '/api/v1/catalog': {
      get: {
        tags: ['Catalog'],
        summary: 'Browse active public products from approved sellers',
        responses: { '200': { description: 'Paginated catalog response' } },
      },
    },
    '/api/v1/catalog/{slug}': {
      get: {
        tags: ['Catalog'],
        summary: 'Fetch public product detail by slug',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Product details with variants' },
          '404': { description: 'Product not found or unpublished' },
        },
      },
    },
    '/api/v1/seller/products': {
      get: {
        tags: ['Catalog', 'Sellers'],
        summary: 'List products owned by authenticated seller',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Seller products' } },
      },
      post: {
        tags: ['Catalog', 'Sellers'],
        summary: 'Create product with variants (APPROVED seller only)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Product created' },
          '403': { description: 'Seller must be APPROVED' },
          '409': { description: 'Slug or SKU conflict' },
        },
      },
    },
    '/api/v1/seller/products/{productId}': {
      patch: {
        tags: ['Catalog', 'Sellers'],
        summary: 'Update seller-owned product',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'productId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Product updated' },
          '403': { description: 'Forbidden if not owner or ADMIN' },
        },
      },
    },
    '/api/v1/seller/products/{productId}/variants/{variantId}/stock': {
      patch: {
        tags: ['Catalog', 'Sellers'],
        summary: 'Atomically adjust variant stock level',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'productId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'variantId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Stock adjusted atomically' },
          '403': { description: 'Forbidden if not owner or ADMIN' },
          '409': { description: 'Cannot reduce stock below reserved or zero' },
        },
      },
    },
    '/api/v1/cart': {
      get: {
        tags: ['Orders'],
        summary: 'Get authenticated buyer cart',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Current shopping cart' } },
      },
    },
    '/api/v1/cart/items': {
      post: {
        tags: ['Orders'],
        summary: 'Add variant quantity to cart',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Updated cart' },
          '409': { description: 'Insufficient available stock' },
        },
      },
    },
    '/api/v1/cart/items/{itemId}': {
      patch: {
        tags: ['Orders'],
        summary: 'Update cart item quantity',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated cart' } },
      },
      delete: {
        tags: ['Orders'],
        summary: 'Remove item from cart',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated cart' } },
      },
    },
    '/api/v1/orders/checkout': {
      post: {
        tags: ['Orders'],
        summary: 'Idempotent multi-vendor checkout',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: false,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '201': { description: 'Order created with vendor splits' },
          '200': { description: 'Idempotent replay returning original order' },
          '409': { description: 'Insufficient stock or idempotency payload mismatch' },
        },
      },
    },
    '/api/v1/orders': {
      get: {
        tags: ['Orders'],
        summary: 'List authenticated buyer orders',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Buyer order history' } },
      },
    },
    '/api/v1/orders/{orderId}': {
      get: {
        tags: ['Orders'],
        summary: 'Get single order with vendor splits',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Order details' } },
      },
    },
    '/api/v1/seller/orders': {
      get: {
        tags: ['Orders', 'Sellers'],
        summary: 'List vendor sub-orders for authenticated seller',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Vendor sub-orders' } },
      },
    },
    '/api/v1/seller/orders/{vendorOrderId}/status': {
      patch: {
        tags: ['Orders', 'Sellers'],
        summary: 'Update fulfillment status on owned vendor sub-order',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'vendorOrderId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Vendor sub-order status updated' },
          '403': { description: 'Forbidden if not owner or ADMIN' },
        },
      },
    },
    '/api/v1/payments/intents': {
      post: {
        tags: ['Payments'],
        summary: 'Create or retrieve sandbox payment intent for an owned order',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Payment intent created' },
          '200': { description: 'Existing payment intent returned idempotently' },
          '403': { description: 'Forbidden for another buyer order' },
        },
      },
    },
    '/api/v1/payments/orders/{orderId}': {
      get: {
        tags: ['Payments'],
        summary: 'Get payment intent status for an order',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Payment intent status' } },
      },
    },
    '/api/v1/webhooks/payments': {
      post: {
        tags: ['Payments'],
        summary: 'Idempotent HMAC-SHA256 payment webhook receiver',
        parameters: [
          {
            name: 'X-MarketSphere-Signature',
            in: 'header',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': { description: 'Webhook processed (or replayed idempotently)' },
          '401': { description: 'Invalid HMAC signature' },
        },
      },
    },
    '/api/v1/seller/payouts': {
      get: {
        tags: ['Payments', 'Sellers'],
        summary: 'List seller payout ledger entries (90% net after 10% platform fee)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Seller payouts' } },
      },
    },
    '/api/v1/admin/payouts': {
      get: {
        tags: ['Payments', 'Admin'],
        summary: 'List all marketplace payouts (Admin only)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'All payouts' } },
      },
    },
    '/api/v1/admin/payouts/{payoutId}/settle': {
      patch: {
        tags: ['Payments', 'Admin'],
        summary: 'Mark a seller payout as PAID (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'payoutId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Payout settled' } },
      },
    },
    '/api/v1/catalog/{slug}/reviews': {
      get: {
        tags: ['Reviews', 'Catalog'],
        summary: 'List published reviews and aggregated rating summary for a product',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Reviews and rating summary' } },
      },
    },
    '/api/v1/products/{productId}/reviews': {
      post: {
        tags: ['Reviews'],
        summary: 'Submit a verified-purchase product review',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'productId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '201': { description: 'Review created' },
          '403': { description: 'Buyer has not purchased this product' },
          '409': { description: 'Duplicate review by same buyer' },
        },
      },
    },
    '/api/v1/reviews/{reviewId}': {
      patch: {
        tags: ['Reviews'],
        summary: 'Edit own review',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'reviewId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Review updated' } },
      },
      delete: {
        tags: ['Reviews'],
        summary: 'Delete own review',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'reviewId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '204': { description: 'Review deleted' } },
      },
    },
    '/api/v1/admin/reviews/{reviewId}/status': {
      patch: {
        tags: ['Reviews', 'Admin'],
        summary: 'Moderate review visibility (PUBLISHED or HIDDEN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'reviewId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Review moderation status updated' } },
      },
    },
    '/api/v1/search/semantic': {
      get: {
        tags: ['Catalog'],
        summary: 'Semantic AI product search with graceful lexical fallback',
        parameters: [
          { name: 'q', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'limit', in: 'query', required: false, schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          '200': { description: 'Ranked search results with mode and degraded flag' },
        },
      },
    },
    '/api/v1/assistant/ask': {
      post: {
        tags: ['AI Assistant'],
        summary: 'Ask LangGraph AI assistant; consequential actions pause for human approval',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Advisory reply or pending human-approval proposal' } },
      },
    },
    '/api/v1/assistant/proposals': {
      get: {
        tags: ['AI Assistant'],
        summary: 'List AI action proposals (own proposals for users, all for ADMIN)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Proposals list' } },
      },
    },
    '/api/v1/admin/assistant/proposals/{proposalId}/decision': {
      post: {
        tags: ['AI Assistant', 'Admin'],
        summary: 'Approve or reject a consequential AI action proposal (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'proposalId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Proposal decision persisted' },
          '403': { description: 'Requires ADMIN role' },
          '409': { description: 'Proposal already decided' },
        },
      },
    },
    '/api/v1/seller/analytics': {
      get: {
        tags: ['Sellers'],
        summary: 'Get seller-scoped KPIs, payout totals, and low-stock alerts',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Seller analytics' } },
      },
    },
    '/api/v1/admin/analytics': {
      get: {
        tags: ['Admin'],
        summary: 'Get platform-wide marketplace analytics (Admin only)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Platform analytics' } },
      },
    },
    '/api/v1/admin/audit-logs': {
      get: {
        tags: ['Admin'],
        summary: 'List governance audit log entries (Admin only)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Audit log entries' } },
      },
    },
    '/api/v1/disputes': {
      post: {
        tags: ['Orders'],
        summary: 'Open a dispute/refund request on an owned vendor sub-order',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Dispute opened' },
          '403': { description: 'Forbidden for non-owner' },
          '409': { description: 'Duplicate or cancelled sub-order' },
        },
      },
      get: {
        tags: ['Orders'],
        summary: 'List disputes scoped by BUYER, SELLER, or ADMIN role',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Disputes list' } },
      },
    },
    '/api/v1/admin/disputes/{disputeId}/resolve': {
      post: {
        tags: ['Orders', 'Admin'],
        summary: 'Resolve a dispute (APPROVED_REFUND or REJECTED) with audit logging',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'disputeId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Dispute resolved' },
          '403': { description: 'Requires ADMIN role' },
          '409': { description: 'Dispute already resolved' },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      DependencyStatus: {
        type: 'object',
        required: ['status'],
        properties: {
          status: { type: 'string', enum: ['up', 'down', 'degraded'] },
          latencyMs: { type: 'number' },
          message: { type: 'string' },
        },
      },
      HealthCheckResponse: {
        type: 'object',
        required: ['status', 'service', 'version', 'environment', 'timestamp', 'uptimeSeconds'],
        properties: {
          status: { type: 'string', enum: ['ok', 'degraded', 'error'] },
          service: { type: 'string', example: 'marketsphere-api' },
          version: { type: 'string', example: '0.2.0' },
          environment: { type: 'string', example: 'development' },
          timestamp: { type: 'string', format: 'date-time' },
          uptimeSeconds: { type: 'number' },
        },
      },
      ReadinessCheckResponse: {
        allOf: [
          { $ref: '#/components/schemas/HealthCheckResponse' },
          {
            type: 'object',
            required: ['checks'],
            properties: {
              checks: {
                type: 'object',
                additionalProperties: { $ref: '#/components/schemas/DependencyStatus' },
              },
            },
          },
        ],
      },
      RegisterRequest: {
        type: 'object',
        required: ['email', 'password', 'fullName'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8 },
          fullName: { type: 'string', minLength: 2 },
          role: { type: 'string', enum: ['BUYER', 'SELLER'], default: 'BUYER' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string' },
        },
      },
      RefreshTokenRequest: {
        type: 'object',
        required: ['refreshToken'],
        properties: {
          refreshToken: { type: 'string' },
        },
      },
      OnboardSellerRequest: {
        type: 'object',
        required: ['storeName', 'slug'],
        properties: {
          storeName: { type: 'string' },
          slug: { type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' },
          description: { type: 'string' },
        },
      },
      AuthResponse: {
        type: 'object',
        required: ['user', 'tokens'],
        properties: {
          user: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              email: { type: 'string' },
              fullName: { type: 'string' },
              role: { type: 'string', enum: ['BUYER', 'SELLER', 'ADMIN'] },
              isActive: { type: 'boolean' },
              createdAt: { type: 'string', format: 'date-time' },
            },
          },
          tokens: {
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              refreshToken: { type: 'string' },
              tokenType: { type: 'string', example: 'Bearer' },
              expiresIn: { type: 'string', example: '15m' },
            },
          },
        },
      },
    },
  },
} as const;
