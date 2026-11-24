"use strict";
// Compatibilidad con los consumidores existentes; una sola identidad para todos los envíos.
const { renderEmail } = require("./emailTemplates");
const renderCompanyApprovalEmail = async (props) =>
  renderEmail({
    templateId: "company-approved",
    data: props,
    supportEmail: props.supportEmail,
    logoSrc: props.logoSrc,
  }).html;
const renderCompanyPendingReviewEmail = async (props) =>
  renderEmail({
    templateId: "company-pending",
    data: props,
    supportEmail: props.supportEmail,
    logoSrc: props.logoSrc,
  }).html;
const renderCompanyRejectionEmail = async (props) =>
  renderEmail({
    templateId: "company-rejected",
    data: props,
    supportEmail: props.supportEmail,
    logoSrc: props.logoSrc,
  }).html;
module.exports = {
  renderCompanyApprovalEmail,
  renderCompanyPendingReviewEmail,
  renderCompanyRejectionEmail,
};
