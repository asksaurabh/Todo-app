const Joi = require("joi");

const createTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required().messages({
    "string.empty": "Title cannot be empty",
    "string.max": "Title cannot exceed 200 characters",
    "any.required": "Title is required",
  }),
  description: Joi.string().trim().max(1000).allow("").optional().messages({
    "string.max": "Description cannot exceed 1000 characters",
  }),
});

const updateTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).optional().messages({
    "string.empty": "Title cannot be empty",
    "string.max": "Title cannot exceed 200 characters",
  }),
  description: Joi.string().trim().max(1000).allow("").optional().messages({
    "string.max": "Description cannot exceed 1000 characters",
  }),
  status: Joi.string()
    .valid("Pending", "In Progress", "Completed")
    .optional()
    .messages({
      "any.only": "Status must be one of: Pending, In Progress, Completed",
    }),
})
  .min(1)
  .messages({
    "object.min": "At least one field is required to update",
  });

module.exports = { createTaskSchema, updateTaskSchema };
