'use strict';

const JSZip = require('jszip');
const sharp = require('sharp');
const makePdf = require('./corePdfFixture');

async function makeDocx() {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>CV sintético</w:t></w:r></w:p></w:body></w:document>');
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function makeCvFixtures() {
  const pixel = () => sharp({ create: { width: 3, height: 3, channels: 3, background: '#0099a8' } });
  return [
    ['Candidato.pdf', 'application/pdf', makePdf()],
    ['Candidato.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', await makeDocx()],
    ['Candidato.jpg', 'image/jpeg', await pixel().jpeg().toBuffer()],
    ['Candidato.jpeg', 'image/jpeg', await pixel().jpeg().toBuffer()],
    ['Candidato.png', 'image/png', await pixel().png().toBuffer()],
  ];
}

module.exports = { makeCvFixtures };
