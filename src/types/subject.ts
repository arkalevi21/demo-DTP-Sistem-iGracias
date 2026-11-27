import { SubjectDTO } from './api';

export type { SubjectDTO };

export interface SubjectMember {
    id: string;
    name: string;
    identifier: string;
    class?: string;
    avatar?: string;
}

export interface SubjectDetailDTO extends SubjectDTO {
    mentorName?: string;
    mentorIdentifier?: string;
    studentsCount?: number;
    students?: SubjectMember[];
}

export interface CreateSubjectDTO {
    code: string;
    name: string;
    description: string;
    mentorId?: string | null;
    studentIds?: string[];
}

export interface UpdateSubjectDTO extends Partial<CreateSubjectDTO> {
    id: string;
}

