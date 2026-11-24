const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({ error: 'Usuario no autenticado o no se encontró su rol.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Acceso denegado: No tienes permiso para realizar esta acción.' });
    }

    next();
  };
};

module.exports = {
  authorizeRoles
};
