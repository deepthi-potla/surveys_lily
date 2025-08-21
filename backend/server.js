const express = require('express');
const cors = require('cors');
const mysql = require('mysql2');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
    origin: ["http://localhost:3000", "http://localhost:3001"],
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Database connection
const db = mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'waterlily_survey',
    port: process.env.DB_PORT || 3306
});

// Test database connection
db.connect((err) => {
    if (err) {
        console.error('Database connection failed:', err.message);
        process.exit(1);
    }
    console.log('✅ Connected to MySQL database');
});

// Routes

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'Waterlily Survey API is running',
        timestamp: new Date().toISOString()
    });
});

// Get all survey responses
app.get('/api/surveys', (req, res) => {
    const query = `
        SELECT sr.*, u.email 
        FROM survey_responses sr 
        LEFT JOIN users u ON sr.user_id = u.id 
        ORDER BY sr.completed_at DESC
    `;
    
    db.query(query, (err, results) => {
        if (err) {
            console.error('Error fetching surveys:', err);
            return res.status(500).json({ error: 'Failed to fetch surveys' });
        }
        
        // Parse JSON fields
        const formattedResults = results.map(row => ({
            ...row,
            chronic_conditions: row.chronic_conditions ? JSON.parse(row.chronic_conditions) : [],
            insurance: row.insurance ? JSON.parse(row.insurance) : []
        }));
        
        res.json(formattedResults);
    });
});

// Get a specific survey response by ID
app.get('/api/surveys/:id', (req, res) => {
    const { id } = req.params;
    const query = `
        SELECT sr.*, u.email 
        FROM survey_responses sr 
        LEFT JOIN users u ON sr.user_id = u.id 
        WHERE sr.id = ?
    `;
    
    db.query(query, [id], (err, results) => {
        if (err) {
            console.error('Error fetching survey:', err);
            return res.status(500).json({ error: 'Failed to fetch survey' });
        }
        
        if (results.length === 0) {
            return res.status(404).json({ error: 'Survey not found' });
        }
        
        const survey = results[0];
        // Parse JSON fields
        survey.chronic_conditions = survey.chronic_conditions ? JSON.parse(survey.chronic_conditions) : [];
        survey.insurance = survey.insurance ? JSON.parse(survey.insurance) : [];
        
        res.json(survey);
    });
});

// Submit a new survey
app.post('/api/surveys', (req, res) => {
    const {
        email,
        age,
        gender,
        location,
        marital_status,
        dependents,
        overall_health,
        chronic_conditions,
        medications,
        mobility,
        family_history,
        annual_income,
        savings,
        insurance,
        retirement_savings,
        property_ownership
    } = req.body;

    // Validation
    if (!age || !gender || !location) {
        return res.status(400).json({ error: 'Missing required fields: age, gender, location' });
    }

    // First, create or find user
    const userQuery = email ? 
        'INSERT INTO users (email) VALUES (?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)' :
        'INSERT INTO users (email) VALUES (NULL)';
    
    const userValues = email ? [email] : [];
    
    db.query(userQuery, userValues, (err, userResult) => {
        if (err) {
            console.error('Error creating user:', err);
            return res.status(500).json({ error: 'Failed to create user' });
        }
        
        const userId = userResult.insertId;
        
        // Insert survey response
        const surveyQuery = `
            INSERT INTO survey_responses (
                user_id, age, gender, location, marital_status, dependents,
                overall_health, chronic_conditions, medications, mobility, family_history,
                annual_income, savings, insurance, retirement_savings, property_ownership
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        const surveyValues = [
            userId,
            age,
            gender,
            location,
            marital_status,
            dependents,
            overall_health,
            JSON.stringify(chronic_conditions || []),
            medications,
            mobility,
            family_history,
            annual_income,
            savings,
            JSON.stringify(insurance || []),
            retirement_savings,
            property_ownership
        ];
        
        db.query(surveyQuery, surveyValues, (err, surveyResult) => {
            if (err) {
                console.error('Error saving survey:', err);
                return res.status(500).json({ error: 'Failed to save survey' });
            }
            
            res.status(201).json({
                message: 'Survey submitted successfully',
                surveyId: surveyResult.insertId,
                userId: userId
            });
        });
    });
});

// Update an existing survey
app.put('/api/surveys/:id', (req, res) => {
    const { id } = req.params;
    const {
        age,
        gender,
        location,
        marital_status,
        dependents,
        overall_health,
        chronic_conditions,
        medications,
        mobility,
        family_history,
        annual_income,
        savings,
        insurance,
        retirement_savings,
        property_ownership
    } = req.body;

    const query = `
        UPDATE survey_responses SET
            age = ?, gender = ?, location = ?, marital_status = ?, dependents = ?,
            overall_health = ?, chronic_conditions = ?, medications = ?, mobility = ?, 
            family_history = ?, annual_income = ?, savings = ?, insurance = ?, 
            retirement_savings = ?, property_ownership = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `;
    
    const values = [
        age, gender, location, marital_status, dependents,
        overall_health, JSON.stringify(chronic_conditions || []), medications, mobility,
        family_history, annual_income, savings, JSON.stringify(insurance || []),
        retirement_savings, property_ownership, id
    ];
    
    db.query(query, values, (err, result) => {
        if (err) {
            console.error('Error updating survey:', err);
            return res.status(500).json({ error: 'Failed to update survey' });
        }
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Survey not found' });
        }
        
        res.json({ message: 'Survey updated successfully' });
    });
});

// Delete a survey
app.delete('/api/surveys/:id', (req, res) => {
    const { id } = req.params;
    
    db.query('DELETE FROM survey_responses WHERE id = ?', [id], (err, result) => {
        if (err) {
            console.error('Error deleting survey:', err);
            return res.status(500).json({ error: 'Failed to delete survey' });
        }
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Survey not found' });
        }
        
        res.json({ message: 'Survey deleted successfully' });
    });
});

// Get survey statistics
app.get('/api/stats', (req, res) => {
    const queries = {
        totalSurveys: 'SELECT COUNT(*) as count FROM survey_responses',
        avgAge: 'SELECT AVG(age) as avg_age FROM survey_responses WHERE age IS NOT NULL',
        genderDistribution: `
            SELECT gender, COUNT(*) as count 
            FROM survey_responses 
            WHERE gender IS NOT NULL 
            GROUP BY gender
        `,
        healthDistribution: `
            SELECT overall_health, COUNT(*) as count 
            FROM survey_responses 
            WHERE overall_health IS NOT NULL 
            GROUP BY overall_health
        `
    };
    
    const stats = {};
    let completed = 0;
    const totalQueries = Object.keys(queries).length;
    
    Object.entries(queries).forEach(([key, query]) => {
        db.query(query, (err, results) => {
            if (!err) {
                stats[key] = results;
            }
            completed++;
            
            if (completed === totalQueries) {
                res.json(stats);
            }
        });
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📊 API endpoints available at http://localhost:${PORT}/api/`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    db.end(() => {
        console.log('Database connection closed.');
        process.exit(0);
    });
});