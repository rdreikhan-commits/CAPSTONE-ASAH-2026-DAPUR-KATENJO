import Joi from 'joi';

export const stateSchema = Joi.object({
  menus: Joi.array().min(1).required(),
  ingredients: Joi.array().required(),
  orders: Joi.array().required(),
  ledger: Joi.array().required(),
  fixedAssets: Joi.array().required(),
  customers: Joi.array().required(),
  suppliers: Joi.array().required(),
  employees: Joi.array().required(),
  settings: Joi.object({
    name: Joi.string().required(),
  })
    .unknown(true)
    .required(),
}).unknown(true);

export const uploadImageSchema = Joi.object({
  menuId: Joi.string().max(64).optional(),
  dataUrl: Joi.string()
    .pattern(/^data:image\/(png|jpeg|jpg|webp);base64,/i)
    .required()
    .messages({
      'string.pattern.base': 'Format gambar harus PNG, JPG, atau WebP (base64 data URL).',
      'any.required': 'Data gambar wajib disertakan.',
    }),
});

export const aiPromptSchema = Joi.object({
  prompt: Joi.string().trim().min(3).max(500).required().messages({
    'string.min': 'Pertanyaan atau instruksi AI minimal 3 karakter.',
    'string.max': 'Pertanyaan AI maksimal 500 karakter.',
    'any.required': 'Prompt AI wajib diisi.',
  }),
  focus: Joi.string().valid('sales', 'stock', 'promo', 'finance').default('sales'),
  simulateError: Joi.boolean().optional(),
});

export const customerLoginSchema = Joi.object({
  identifier: Joi.string().trim().min(1).max(64).required(),
  pin: Joi.string().min(1).max(32).required(),
});

export const dsPredictionSchema = Joi.object({
  modelVersion: Joi.string().trim().required(),
  generatedAt: Joi.string().optional(),
  demandForecast: Joi.array()
    .items(
      Joi.object({
        menuId: Joi.string().required(),
        menuName: Joi.string().required(),
        predictedQtyNext7d: Joi.number().min(0).required(),
        confidence: Joi.number().min(0).max(1).required(),
        trend: Joi.string().valid('naik', 'stabil', 'turun').required(),
      })
    )
    .min(1)
    .required(),
  restockAlerts: Joi.array()
    .items(
      Joi.object({
        ingId: Joi.string().required(),
        ingName: Joi.string().required(),
        daysUntilEmpty: Joi.number().min(0).required(),
        recommendedRestockGram: Joi.number().min(0).required(),
      })
    )
    .optional(),
});

export const expenseClassifySchema = Joi.object({
  desc: Joi.string().trim().min(3).max(200).required().messages({
    'string.min': 'Deskripsi pengeluaran minimal 3 karakter.',
    'string.max': 'Deskripsi pengeluaran maksimal 200 karakter.',
    'any.required': 'Deskripsi pengeluaran wajib diisi.',
  }),
});

export const financeNarrativeSchema = Joi.object({
  periodLabel: Joi.string().trim().min(1).max(40).required(),
  netRevenue: Joi.number().required(),
  grossProfit: Joi.number().required(),
  grossMarginPct: Joi.number().required(),
  netProfit: Joi.number().required(),
  netMarginPct: Joi.number().required(),
  totalCashOpex: Joi.number().required(),
  netOperatingCashFlow: Joi.number().required(),
  opexByCategory: Joi.object().pattern(Joi.string(), Joi.number()).default({}),
  lowStockCount: Joi.number().integer().min(0).default(0),
  lowStockNames: Joi.array().items(Joi.string()).max(50).default([]),
  topSellerName: Joi.string().allow(null).default(null),
  topSellerQty: Joi.number().integer().allow(null).default(null),
});

export const menuRecommendationSchema = Joi.object({
  menuIds: Joi.array().items(Joi.string().trim().max(64)).min(1).max(50).required().messages({
    'array.min': 'Keranjang minimal berisi 1 menu.',
    'any.required': 'menuIds wajib diisi.',
  }),
  limit: Joi.number().integer().min(1).max(6).default(3),
});

const chatFields = {
  message: Joi.string().trim().min(1).max(300).required().messages({
    'string.empty': 'Pesan tidak boleh kosong.',
    'string.max': 'Pesan maksimal 300 karakter.',
    'any.required': 'Pesan wajib diisi.',
  }),
  history: Joi.array()
    .items(
      Joi.object({
        role: Joi.string().valid('user', 'assistant').required(),
        content: Joi.string().allow('').max(4000).required(),
      })
    )
    .max(10)
    .default([]),
};

export const customerChatSchema = Joi.object({
  ...chatFields,
  cart: Joi.array().items(Joi.string().max(64)).max(50).default([]),
});

export const ownerChatSchema = Joi.object(chatFields);

export function validateBody(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: false,
    });
    if (error) {
      return res.status(400).json({
        ok: false,
        error: 'Validasi data gagal',
        details: error.details.map((d) => d.message),
      });
    }
    req.body = value;
    next();
  };
}

export const loginSchema = Joi.object({
  username: Joi.string().trim().min(1).max(64).required(),
  pin: Joi.string().min(1).max(32).required(),
});

export const verifyPinSchema = Joi.object({
  employeeId: Joi.string().max(64).required(),
  pin: Joi.string().min(1).max(32).required(),
});

export const pinChangeSchema = Joi.object({
  employeeId: Joi.string().max(64).required(),
  newPin: Joi.string()
    .pattern(/^\d{4}$/)
    .required()
    .messages({ 'string.pattern.base': 'PIN harus tepat 4 angka.' }),
  currentPin: Joi.string().max(32).allow('').optional(),
});

export const customerPinResetSchema = Joi.object({
  newPin: Joi.string()
    .pattern(/^\d{4}$/)
    .required()
    .messages({ 'string.pattern.base': 'PIN harus tepat 4 angka.' }),
});
