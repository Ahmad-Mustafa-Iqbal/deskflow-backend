import * as commentService from '../services/comment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listComments = asyncHandler(async (req, res) => {
  const comments = await commentService.listComments(req.params.id, req.user);
  res.status(200).json({ success: true, data: comments });
});

export const addComment = asyncHandler(async (req, res) => {
  const comment = await commentService.addComment(req.params.id, req.body, req.user);
  res.status(201).json({ success: true, data: comment });
});
