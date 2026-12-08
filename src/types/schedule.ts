export type ScheduleType = 'Internal' | 'Industrial' | 'internal' | 'industry';

export interface ScheduleItem {
    id: string;
    code: string;
    topic: string;
    goal: string;
    assessment: string;
    assessmentScore?: number; // 0–100
    teacher: string;
    type: ScheduleType;
    weeks: number[]; // 1, 2, 3, 4
    materialUrl?: string;
    materialType?: 'pdf' | 'link';
    dayOfWeek?: 'Rabu' | 'Kamis';
    room?: string;
    startTime?: string;
    endTime?: string;
}

export interface Mentor {
    id: string;
    name: string;
    role: string; // 'Internal' | 'Industri'
    avatar: string;
    bidang_id?: string | null;
    subject?: string;
    company?: string;
    type?: string;
}

export interface CreateSchedulePayload {
    code: string;
    topic: string;
    goal: string;
    assessment: string;
    teacher: string;
    type: ScheduleType;
    month: string;
    weeks: number[];
    materialUrl?: string;
    materialType?: 'pdf' | 'link';
}

