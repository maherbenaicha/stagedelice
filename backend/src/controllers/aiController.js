const { getPool, sql } = require('../config/database');
const { generateQuestions, chatWithAssistant } = require('../services/geminiService');

exports.generate = async (req, res) => {
  try {
    const { technology, level = 'moyen', count = 5, test_id, save = false } = req.body;

    if (!technology) {
      return res.status(400).json({ message: 'Le champ "technology" est requis' });
    }

    const questions = await generateQuestions({
      technology,
      level,
      count: Math.min(Math.max(Number(count) || 5, 1), 15),
    });

    if (!save) {
      return res.json({ questions });
    }

    if (!test_id) {
      return res.status(400).json({ message: 'test_id est requis pour enregistrer les questions' });
    }

    const pool = await getPool();
    const posResult = await pool.request()
      .input('test_id', sql.Int, test_id)
      .query('SELECT ISNULL(MAX(position), 0) as maxPos FROM Questions WHERE test_id=@test_id');
    let position = posResult.recordset[0].maxPos;

    const insertedIds = [];
    for (const q of questions) {
      position += 1;
      const result = await pool.request()
        .input('test_id', sql.Int, test_id)
        .input('text', sql.NVarChar(sql.MAX), q.text)
        .input('options', sql.NVarChar(sql.MAX), JSON.stringify(q.options))
        .input('correct_answer', sql.Int, q.correct_answer)
        .input('difficulty', sql.VarChar, q.difficulty)
        .input('points', sql.Int, q.points)
        .input('position', sql.Int, position)
        .query(`INSERT INTO Questions (test_id, text, options, correct_answer, difficulty, points, position)
                OUTPUT INSERTED.id VALUES (@test_id, @text, @options, @correct_answer, @difficulty, @points, @position)`);
      insertedIds.push(result.recordset[0].id);
    }

    res.status(201).json({ message: 'Questions générées et enregistrées', count: insertedIds.length, ids: insertedIds });
  } catch (err) {
    res.status(500).json({ message: 'Erreur lors de la génération des questions', error: err.message });
  }
};

exports.chat = async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Le champ "message" est requis' });
    }

    const pool = await getPool();
    const context = {};

    // Chaque requête SQL est isolée — une erreur n'arrête pas les autres
    const safeQuery = async (label, fn) => {
      try { context[label] = await fn(); }
      catch (e) { 
        console.warn(`[AI Chat] Requête "${label}" échouée :`, e.message);
        context[label] = null; 
      }
    };

    await safeQuery('total_tests_actifs', async () => {
      const r = await pool.request().query('SELECT COUNT(*) AS total FROM Tests WHERE is_active=1');
      return r.recordset[0].total;
    });

    await safeQuery('total_sessions_soumises', async () => {
      const r = await pool.request().query('SELECT COUNT(*) AS total FROM CandidateSessions WHERE submitted_at IS NOT NULL');
      return r.recordset[0].total;
    });

    await safeQuery('total_sessions_reussies', async () => {
      const r = await pool.request().query(`SELECT COUNT(*) AS total FROM CandidateSessions WHERE status=N'réussi'`);
      return r.recordset[0].total;
    });

    await safeQuery('score_moyen_tests', async () => {
      const r = await pool.request().query('SELECT AVG(CAST(score AS FLOAT)) AS avg FROM CandidateSessions WHERE submitted_at IS NOT NULL');
      return Math.round(r.recordset[0].avg || 0);
    });

    await safeQuery('stats_par_test', async () => {
      const r = await pool.request().query(`
        SELECT t.title, t.category, COUNT(cs.id) AS sessions,
          AVG(CAST(cs.score AS FLOAT)) AS score_moyen,
          SUM(CASE WHEN cs.status=N'réussi' THEN 1 ELSE 0 END) AS reussis
        FROM Tests t LEFT JOIN CandidateSessions cs ON t.id=cs.test_id AND cs.submitted_at IS NOT NULL
        WHERE t.is_active=1
        GROUP BY t.id, t.title, t.category`);
      return r.recordset.map(row => ({ ...row, score_moyen: Math.round(row.score_moyen || 0) }));
    });

    await safeQuery('sessions_recentes', async () => {
      const r = await pool.request().query(`
        SELECT TOP 8 cs.candidate_name, cs.candidate_email, t.title, cs.score, cs.status, cs.created_at
        FROM CandidateSessions cs JOIN Tests t ON cs.test_id=t.id
        WHERE cs.submitted_at IS NOT NULL
        ORDER BY cs.created_at DESC`);
      return r.recordset;
    });

    await safeQuery('total_candidats_talent', async () => {
      const r = await pool.request().query('SELECT COUNT(*) AS total FROM Candidates');
      return r.recordset[0].total;
    });

    await safeQuery('offres_par_statut', async () => {
      const r = await pool.request().query('SELECT status, COUNT(*) AS total FROM JobOffers GROUP BY status');
      return r.recordset;
    });

    await safeQuery('candidatures_par_statut', async () => {
      const r = await pool.request().query('SELECT status, COUNT(*) AS total FROM CandidateApplications GROUP BY status');
      return r.recordset;
    });

    await safeQuery('candidatures_recentes', async () => {
      const r = await pool.request().query(`
        SELECT TOP 8 c.full_name, jo.title AS offre, ca.status, ccs.score_global
        FROM CandidateApplications ca
        JOIN Candidates c ON c.id = ca.candidate_id
        JOIN JobOffers jo ON jo.id = ca.job_offer_id
        LEFT JOIN CandidateCompatibilityScores ccs ON ccs.application_id = ca.id
        ORDER BY ca.created_at DESC`);
      return r.recordset;
    });

    const reply = await chatWithAssistant({ message, history, context });
    res.json({ reply });

  } catch (err) {
    console.error('[AI Chat] Erreur globale :', err.message);
    res.status(500).json({ 
      message: "Erreur lors de la génération de la réponse de l'assistant", 
      error: err.message 
    });
  }
};