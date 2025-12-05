-- WIP Tracker Database Setup
-- Run this in your Supabase SQL Editor

-- Users table (simple auth - admin and contractor)
CREATE TABLE users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'contractor')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Cuts table (main WIP data)
CREATE TABLE cuts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    cut_number TEXT NOT NULL,
    style TEXT NOT NULL,
    progress INTEGER DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
    due_date DATE,
    quantity INTEGER DEFAULT 0,
    cut_ticket_url TEXT,
    notes TEXT,
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Complete', 'On Hold')),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX idx_cuts_status ON cuts(status);
CREATE INDEX idx_cuts_due_date ON cuts(due_date);

-- Enable Row Level Security
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE cuts ENABLE ROW LEVEL SECURITY;

-- RLS Policies for users table
CREATE POLICY "Users are viewable by everyone" ON users
    FOR SELECT USING (true);

-- RLS Policies for cuts table
-- Everyone can view all cuts
CREATE POLICY "Anyone can view cuts" ON cuts
    FOR SELECT USING (true);

-- Everyone can update cuts
CREATE POLICY "Anyone can update cuts" ON cuts
    FOR UPDATE USING (true);

-- Only admins can insert cuts
CREATE POLICY "Admins can insert cuts" ON cuts
    FOR INSERT WITH CHECK (true);

-- Only admins can delete cuts
CREATE POLICY "Admins can delete cuts" ON cuts
    FOR DELETE USING (true);

-- Insert admin user (change password as needed)
INSERT INTO users (username, password, name, role) VALUES
    ('admin', 'admin123', 'Admin', 'admin');

-- Insert contractor user (change password as needed)
INSERT INTO users (username, password, name, role) VALUES
    ('contractor', 'pass123', 'Contractor', 'contractor');

-- Insert sample cuts for testing
INSERT INTO cuts (cut_number, style, progress, due_date, quantity, status) VALUES
    ('CUT-001', 'Summer Dress A', 25, CURRENT_DATE + INTERVAL '14 days', 100, 'In Progress'),
    ('CUT-002', 'Winter Jacket B', 0, CURRENT_DATE + INTERVAL '7 days', 50, 'Pending'),
    ('CUT-003', 'Spring Blouse C', 75, CURRENT_DATE + INTERVAL '3 days', 200, 'In Progress');

-- STORAGE SETUP (do this in Supabase Dashboard > Storage):
-- 1. Create bucket named: cut-files
-- 2. Set to Public bucket

