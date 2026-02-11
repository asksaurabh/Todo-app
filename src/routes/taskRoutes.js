const express = require("express");
const router = express.Router();
const {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
} = require("../controllers/taskController");
const validate = require("../middlewares/validate");
const {
  createTaskSchema,
  updateTaskSchema,
} = require("../validations/taskValidation");
const protect = require("../middlewares/auth");

router.use(protect);

router.route("/").get(getTasks).post(validate(createTaskSchema), createTask);
router
  .route("/:id")
  .get(getTaskById)
  .put(validate(updateTaskSchema), updateTask)
  .delete(deleteTask);

module.exports = router;
