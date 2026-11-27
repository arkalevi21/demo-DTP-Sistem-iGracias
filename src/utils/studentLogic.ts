import type { Student, LearnerCategory, StudentAnalysis } from '@/types';

export type { LearnerCategory, StudentAnalysis };

export const analyzeStudent = (student: Student): StudentAnalysis => {
    // 1. Explicit kategori_mapping from DB (SRS: Fast Learner = Ready to Hire)
    if (student.kategori_mapping === 'fast') {
        return {
            category: 'Fast',
            reason: 'Fast Learner (Ready to Hire)',
            isReadyToHire: true,
            readinessScore: 100
        };
    }
    if (student.kategori_mapping === 'slow') {
        return {
            category: 'Slow',
            reason: 'Slow Learner (Memerlukan Pendampingan Belajar)',
            isReadyToHire: false,
            readinessScore: 40
        };
    }
    if (student.kategori_mapping === 'middle') {
        return {
            category: 'Middle',
            reason: 'Middle Learner (Progres Belajar Sesuai Kurikulum)',
            isReadyToHire: false,
            readinessScore: 70
        };
    }
    if (student.kategori_mapping === 'belum_dipetakan') {
        return {
            category: 'belum_dipetakan',
            reason: 'Belum dilakukan pemetaan talenta',
            isReadyToHire: false,
            readinessScore: 0
        };
    }

    const { attendance, journal = { green: 0, yellow: 0, red: 0 } } = student;
    const totalEntries = (journal.green || 0) + (journal.yellow || 0) + (journal.red || 0);

    // Safety check for empty data
    if (totalEntries === 0 && (attendance === null || attendance === undefined)) {
        return {
            category: 'belum_dipetakan',
            reason: 'Belum ada data evaluasi jurnal & presensi',
            isReadyToHire: false,
            readinessScore: 0
        };
    }

    const attendanceVal = attendance !== null && attendance !== undefined ? attendance : 0;
    const greenPercentage = totalEntries > 0 ? (journal.green / totalEntries) * 100 : 0;
    const redPercentage = totalEntries > 0 ? (journal.red / totalEntries) * 100 : 0;
    const projectCount = student.projectCount || 0;

    const readinessScore = Math.round(
        (attendanceVal * 0.3) +
        (greenPercentage * 0.3) +
        ((student.avgScore || 0) * 0.2) +
        (Math.min(projectCount, 5) * 4) // Max 20 points for projects
    );

    // 1. SLOW LEARNER Condition
    if (attendance !== null && attendance !== undefined && attendance < 70) {
        return { category: 'Slow', reason: 'Kehadiran di bawah 70% (Kritis)', isReadyToHire: false, readinessScore };
    }
    if (totalEntries > 0 && redPercentage > 30) {
        return { category: 'Slow', reason: `Evaluasi pemahaman kritis (${Math.round(redPercentage)}% Merah)`, isReadyToHire: false, readinessScore };
    }

    // 2. FAST LEARNER Condition (SRS Rule: Fast / Fast Learner = Ready to Hire)
    if (greenPercentage >= 75 && (student.avgScore || 0) >= 85 && attendanceVal >= 85) {
        return {
            category: 'Fast',
            reason: 'Pemahaman materi konsisten & siap industri',
            isReadyToHire: true,
            readinessScore: Math.max(readinessScore, 85)
        };
    }

    // 3. MIDDLE LEARNER (Default)
    return {
        category: 'Middle',
        reason: 'Progres belajar stabil pada target kurikulum',
        isReadyToHire: false,
        readinessScore
    };
};
