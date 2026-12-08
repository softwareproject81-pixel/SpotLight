'use strict';
/**
 * Destination Catalog module: controllers (SDD §4.2).
 * Read the request, call ONE service function, send the OpenAPI status and body. No SQL here.
 */
const service = require('./catalog.service');
const { pageParams } = require('../../utils/paginate');
const { gemValues } = require('../../utils/gemForm');

async function listCategories(req, res) {
  res.json(await service.listCategories());
}

async function listCities(req, res) {
  res.json(await service.listCities());
}

async function listDestinations(req, res) {
  const query = req.validated.query;
  res.json(await service.searchDestinations({ ...query, ...pageParams(query) }, req.session.userId));
}

async function getDestination(req, res) {
  res.json(await service.getDestination(req.validated.params.id, req.session.userId));
}

async function adminUpdateDestination(req, res) {
  res.json(await service.adminUpdateDestination(req.validated.params.id, gemValues(req.validated.body), req.file));
}

async function adminDeleteDestination(req, res) {
  await service.adminDeleteDestination(req.validated.params.id);
  res.status(204).end();
}

module.exports = {
  listCategories, listCities, listDestinations, getDestination, adminUpdateDestination, adminDeleteDestination,
};
