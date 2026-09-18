export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      users: {
        Row: { id: string; created_at: string };
        Insert: { id: string; created_at?: string };
        Update: { created_at?: string };
        Relationships: [];
      };
      analyses: {
        Row: {
          id: string;
          user_id: string;
          input: Json;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          input: Json;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: { input?: Json; updated_at?: string; version?: number };
        Relationships: [];
      };
      analysis_assumptions: {
        Row: { analysis_id: string; user_id: string; assumptions: Json };
        Insert: { analysis_id: string; user_id: string; assumptions: Json };
        Update: { assumptions?: Json };
        Relationships: [
          {
            foreignKeyName: "analysis_assumptions_analysis_owner_fkey";
            columns: ["analysis_id", "user_id"];
            isOneToOne: true;
            referencedRelation: "analyses";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      save_analysis: {
        Args: { p_id: string | null; p_input: Json; p_assumptions: Json };
        Returns: string;
      };
      save_analysis_v2: {
        Args: {
          p_id: string | null;
          p_expected_version: number | null;
          p_input: Json;
          p_assumptions: Json;
        };
        Returns: Json;
      };
      read_analyses_v2: {
        Args: { p_id: string | null };
        Returns: Json[];
      };
      delete_analysis_v2: {
        Args: { p_id: string; p_expected_version: number };
        Returns: string;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
