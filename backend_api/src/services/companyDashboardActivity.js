function createCompanyDashboardActivity(db) {
  return async (req, res) => {
    try {
      const profile = await db.companyProfile.findUnique({
        where: { userId: req.user.userId || req.user.id },
        select: { id: true },
      });
      if (!profile) {
        return res.status(404).json({ success: false, message: 'Perfil de empresa no encontrado.' });
      }

      // Prisma almacena appliedAt en UTC (timestamp sin zona). Los días se cortan en Managua.
      const days = await db.$queryRaw`
        WITH period AS (
          SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Managua')::date AS today
        ),
        daily AS (
          SELECT ((a."appliedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Managua')::date AS day,
                 count(*)::int AS count
          FROM "Application" a
          JOIN "Job" j ON j.id = a."jobId"
          CROSS JOIN period p
          WHERE j."companyProfileId" = ${profile.id}
            AND a."appliedAt" >= (((p.today - 6)::timestamp AT TIME ZONE 'America/Managua') AT TIME ZONE 'UTC')
            AND a."appliedAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
          GROUP BY day
        )
        SELECT (p.today - offsets.days_ago)::text AS date, COALESCE(d.count, 0) AS count
        FROM period p
        CROSS JOIN generate_series(6, 0, -1) AS offsets(days_ago)
        LEFT JOIN daily d ON d.day = p.today - offsets.days_ago
        ORDER BY p.today - offsets.days_ago
      `;
      return res.json({ success: true, data: { days } });
    } catch (error) {
      console.error('[companyDashboardActivity]', error);
      return res.status(500).json({ success: false, message: 'No pudimos obtener la actividad semanal.' });
    }
  };
}

module.exports = { createCompanyDashboardActivity };
