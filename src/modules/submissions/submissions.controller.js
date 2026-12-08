'use strict';
/**
 * Submissions and Moderation module: controllers (SDD §4.2).
 * Read the request, call ONE service function, send the OpenAPI status and body. No SQL here.
 */
const service = require('./submissions.service');
const { pageParams } = require('../../utils/paginate');
const { currentUser } = require('../../middleware/auth');
const { gemValues } = require('../../utils/gemForm');

async function listMySubmissions(req, res) {
  const query = req.validated.query;
  res.json(await service.listMySubmissions(req.session.userId, { status: query.status, ...pageParams(query) }));
}

async function createSubmission(req, res) {
  res.status(201).json(await service.createSubmission(req.session.userId, gemValues(req.validated.body), req.file));
}

async function getSubmission(req, res) {
  res.json(await service.getSubmission(req.validated.params.submissionId, currentUser(req)));
}

async function updateSubmission(req, res) {
  res.json(await service.updateSubmission(
    req.validated.params.submissionId, currentUser(req), gemValues(req.validated.body), req.file
  ));
}

async function stats(req, res) {
  res.json(await service.stats());
}

async function listForModeration(req, res) {
  const query = req.validated.query;
  res.json(await service.listForModeration({ status: query.status, ...pageParams(query) }));
}

async function decide(req, res) {
  res.json(await service.decide(req.validated.params.submissionId, req.session.userId, req.validated.body.status));
}

async function listUsers(req, res) {
  res.json(await service.listUsers(pageParams(req.validated.query)));
}

module.exports = {
  listMySubmissions, createSubmission, getSubmission, updateSubmission, stats, listForModeration, decide, listUsers,
};
