# LESSON NOTIFY 2.0
## Backend Development Plan — Authorization First

**Project:** Lesson Notify 2.0  
**Backend:** Completely new implementation  
**Database:** Supabase PostgreSQL  
**Authentication:** Supabase Auth  
**Server:** Node.js + Express.js  
**Development Language:** JavaScript  

---

# 1. PROJECT DIRECTION

Our goal is to build a completely new, secure, reliable, and scalable backend for Lesson Notify 2.0.

We will not use the existing backend implementation contained in the previously supplied project ZIP. Instead, we will develop a fresh backend architecture from scratch.

The existing frontend and its dashboards will be preserved. Our responsibility is to build the backend infrastructure that will eventually power those interfaces.

### Our Development Strategy

We will follow one major rule:

**AUTHORIZATION FIRST. THOROUGH TESTING SECOND. DASHBOARD FUNCTIONALITY THIRD.**

We will not begin implementing dashboard functionality until the authorization system has been completed, tested, and confirmed to work correctly.

This approach will help us avoid building additional features on top of an insecure or unreliable foundation.

---

# 2. TECHNOLOGY STACK

We have selected the following technologies for the new backend.

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime environment |
| Express.js | Backend server and API routing |
| Supabase | Backend infrastructure and database platform |
| PostgreSQL | Main relational database |
| Supabase Auth | Authentication and identity management |
| JavaScript | Primary development language |
| Row Level Security (RLS) | Database-level access protection |
| Supabase Storage | File storage for future features |
| Supabase Realtime | Real-time functionality for future features |

### Why Supabase + PostgreSQL?

Supabase provides managed PostgreSQL database infrastructure and authentication services.

It will allow us to build a structured backend without having to develop every infrastructure component ourselves.

PostgreSQL will manage our application data, while Supabase Auth will manage user identity, authentication, and sessions.

Express.js will handle application-specific backend operations and authorization logic.

We will prioritize free-tier resources wherever possible and verify any costs before creating paid resources.

---

# 3. PROPOSED BACKEND ARCHITECTURE

The backend will use the following architecture:

### Layer 1 — Frontend

The existing Lesson Notify 2.0 frontend.

It will contain the registration, login, password recovery, and dashboard interfaces.

### Layer 2 — Supabase Authentication

Supabase Auth will handle:

- User registration.
- User login.
- Email verification.
- Password recovery.
- Password management.
- Authentication sessions.
- Access tokens and refresh tokens.
- Logout.

### Layer 3 — PostgreSQL Database

PostgreSQL will store application-related information, including:

- User profiles.
- User roles.
- Permissions.
- Institution records.
- Institution memberships.
- Account status.
- Other authorization-related information.

### Layer 4 — Express.js Backend

Express.js will manage application-specific operations.

It will:

- Verify authenticated users.
- Validate permissions.
- Protect API endpoints.
- Enforce institution-level access.
- Handle privileged administrative operations.
- Communicate with Supabase services.

### Layer 5 — Database Security

PostgreSQL Row Level Security (RLS) will provide an additional security layer.

It will prevent users from accessing or modifying database records they are not authorized to access.

### Architecture Flow

1. A user interacts with the Lesson Notify frontend.
2. The frontend communicates with Supabase Auth or the Express backend.
3. Supabase Auth verifies the user's identity.
4. The backend validates the user's access token.
5. The authorization system checks the user's role and permissions.
6. Database security policies enforce the permitted access.
7. The backend returns the appropriate response.

---

# 4. AUTHORIZATION SYSTEM — OUR FIRST MAJOR OBJECTIVE

This is the most important part of our initial backend development.

We want a reliable authorization system that determines who can access Lesson Notify, what they can access, and what actions they are allowed to perform.

## 4.1 User Registration

We will implement a secure registration system.

It should support:

- Creating new user accounts.
- Validating registration information.
- Secure password handling through Supabase Auth.
- Email verification.
- Creating corresponding user profile records.
- Assigning the appropriate default account status.
- Preventing unauthorized role selection during registration.

## 4.2 User Login

We will implement a secure login system.

It should support:

- Email and password authentication.
- Invalid credential handling.
- Session creation.
- Access token management.
- Refresh token management.
- Appropriate login error messages.

## 4.3 Email Verification

New users should verify their email addresses where required by our registration policy.

The system must:

- Send verification emails.
- Validate verification status.
- Handle expired verification links.
- Support verification resend.
- Prevent access to restricted features when verification is required but incomplete.

## 4.4 Password Recovery

Users must be able to recover their accounts securely.

We will implement:

- Forgot-password requests.
- Password reset emails.
- Secure password reset links.
- Password update functionality.
- Expired or invalid reset-link handling.

## 4.5 User Roles and Permissions

Lesson Notify has different types of users.

We will establish a structured role-based authorization system.

The initial role model will be designed around the actual responsibilities of the platform.

Potential roles include:

- Super Administrator.
- Institution Administrator.
- School Administrator.
- Teacher.
- Student.
- Other authorized staff members.

The final role definitions and permissions will be confirmed before implementation.

Each role will have clearly defined permissions.

For example:

- A teacher should not automatically have access to administrative functions.
- A student should not be able to access teacher-management functions.
- An institution administrator should only manage resources belonging to their authorized institution.
- Privileged administrative operations should require explicit permission.

## 4.6 Institution-Based Authorization

Lesson Notify is designed to support educational institutions.

Therefore, authorization must account for institution membership.

The system should:

- Associate users with their authorized institutions.
- Prevent users from accessing another institution's private records.
- Restrict institution administrators to their authorized institution.
- Validate institution membership before granting access.
- Support future multi-institution functionality.

## 4.7 Protected API Routes

We will protect backend endpoints using authorization middleware.

The system must verify:

- Whether the user is authenticated.
- Whether the user's account is active.
- Whether the user has the required role.
- Whether the user has the required permission.
- Whether the requested institution belongs to the user's authorized access scope.

Unauthorized users must receive appropriate error responses.

## 4.8 Account Status Management

The system should support different account states, including:

- Active.
- Pending verification.
- Suspended.
- Deactivated.

The backend must enforce these states consistently.

A suspended or deactivated account must not retain access to protected application functionality.

## 4.9 Secure Administrator Management

Administrative privileges must be protected.

Ordinary users must never be able to make themselves administrators simply by modifying registration information or sending manipulated API requests.

Privileged roles must be assigned through trusted administrative procedures.

Service-role credentials and other privileged secrets must never be exposed in frontend code.

---

# 5. DEVELOPMENT PHASES

We will divide the backend development into manageable phases.

We will complete and test each phase before moving to the next.

## PHASE 0 — SUPABASE PROJECT SETUP

**Objective:** Establish the new Supabase project.

Tasks:

1. Confirm access to the existing Z Supabase organization.
2. Resolve the organization visibility issue in the connected Supabase account.
3. Create a completely new Supabase project.
4. Name the project `Lesson Notify Backend`.
5. Select the appropriate database region.
6. Obtain the required project credentials.
7. Configure the project securely.

Important:

The new project must belong to the Z organization.

We will not restore or reuse the previously inactive Lesson Notify Supabase project.

## PHASE 1 — NEW BACKEND INITIALIZATION

**Objective:** Establish a clean backend project.

Tasks:

1. Create a new backend directory.
2. Initialize the Node.js project.
3. Install Express.js and required dependencies.
4. Establish the backend folder structure.
5. Configure environment variables.
6. Create the Express server.
7. Establish basic error handling.
8. Test the server locally.

The new backend must remain independent of the old backend implementation.

## PHASE 2 — SUPABASE CONNECTION

**Objective:** Connect the new backend to Supabase.

Tasks:

1. Install the Supabase JavaScript client.
2. Configure the Supabase connection.
3. Store credentials securely.
4. Establish database connectivity.
5. Test the connection.
6. Verify that the backend can communicate with Supabase.

## PHASE 3 — AUTHORIZATION DATABASE STRUCTURE

**Objective:** Create the database structure required for authorization.

We will design and create the necessary tables.

Initial database components may include:

- Profiles.
- Roles.
- Permissions.
- Role-permission relationships.
- Institutions.
- Institution memberships.
- Account status records.

We will define:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Required fields.
- Appropriate indexes.
- Database relationships.

We will also establish the initial Row Level Security policies.

The schema will be designed carefully to support future Lesson Notify functionality.

## PHASE 4 — REGISTRATION AND EMAIL VERIFICATION

**Objective:** Make account creation functional.

Tasks:

1. Implement registration.
2. Validate user information.
3. Create accounts through Supabase Auth.
4. Create corresponding profile records.
5. Configure email verification.
6. Handle registration errors.
7. Test successful and unsuccessful registration.
8. Test verification links.

## PHASE 5 — LOGIN, LOGOUT AND PASSWORD RECOVERY

**Objective:** Complete the essential authentication operations.

Tasks:

1. Implement login.
2. Implement logout.
3. Configure session handling.
4. Implement token refresh handling.
5. Implement forgot-password functionality.
6. Implement password reset.
7. Test invalid credentials.
8. Test expired sessions.
9. Test password recovery.

## PHASE 6 — ROLE-BASED AUTHORIZATION

**Objective:** Ensure that users can only perform actions permitted by their roles.

Tasks:

1. Implement role assignment.
2. Implement permission management.
3. Create authentication middleware.
4. Create role-checking middleware.
5. Create permission-checking middleware.
6. Protect administrative endpoints.
7. Prevent privilege escalation.
8. Test unauthorized access attempts.

## PHASE 7 — INSTITUTION-LEVEL SECURITY

**Objective:** Protect institution-specific information.

Tasks:

1. Implement institution membership validation.
2. Enforce institution-level permissions.
3. Configure Row Level Security policies.
4. Prevent cross-institution data access.
5. Test access restrictions.
6. Verify that users cannot manipulate institution identifiers to access unauthorized information.

## PHASE 8 — FRONTEND AUTHENTICATION INTEGRATION

**Objective:** Connect the existing frontend authentication interfaces to the new backend.

Tasks:

1. Inspect the existing authentication pages.
2. Connect registration forms.
3. Connect login forms.
4. Connect email verification.
5. Connect password recovery.
6. Implement protected frontend navigation.
7. Handle expired sessions.
8. Display appropriate authentication errors.
9. Test the complete frontend authentication experience.

We will preserve the existing frontend design unless a functional adjustment is necessary.

## PHASE 9 — SECURITY AND FUNCTIONAL TESTING

**Objective:** Confirm that the authorization system works correctly and securely.

We will test:

- Successful registration.
- Invalid registration.
- Email verification.
- Successful login.
- Incorrect login credentials.
- Logout.
- Session expiration.
- Token refresh.
- Password recovery.
- Password reset.
- Protected API endpoints.
- Role restrictions.
- Permission restrictions.
- Institution-level restrictions.
- Suspended accounts.
- Deactivated accounts.
- Unauthorized administrator access.
- Privilege escalation attempts.
- Database Row Level Security.

We will fix identified issues and repeat testing until the authorization system meets our acceptance criteria.

## PHASE 10 — AUTHORIZATION COMPLETION

**Objective:** Confirm that the first major backend milestone is complete.

Before moving forward, we must confirm:

- Authentication works.
- Registration works.
- Email verification works.
- Login and logout work.
- Password recovery works.
- Sessions are handled correctly.
- Roles are assigned securely.
- Permissions are enforced.
- Protected routes work.
- Institution-level restrictions work.
- Database security policies work.
- Frontend authentication works.
- Security tests pass.

Only after these requirements are satisfied will we move to dashboard functionality.

---

# 6. SECURITY PRINCIPLES

Security will be considered throughout development, not added at the end.

Our rules:

1. Never store user passwords in plaintext.
2. Use Supabase Auth for password management.
3. Never expose privileged service-role keys in frontend code.
4. Never trust role information supplied by the frontend.
5. Validate permissions on the backend.
6. Enforce database-level security with RLS.
7. Validate institution membership before granting access.
8. Use secure environment variables.
9. Validate incoming API requests.
10. Handle errors without exposing sensitive information.
11. Prevent unauthorized privilege escalation.
12. Apply the principle of least privilege.
13. Protect privileged administrative operations.
14. Keep authentication and authorization logic centralized and testable.

---

# 7. WHAT HAPPENS AFTER AUTHORIZATION?

Once authorization has been completed and thoroughly tested, we will begin implementing the rest of the Lesson Notify backend.

The next major development stage will be the administrative dashboards.

Potential backend modules include:

1. Admin Command Center.
2. People Management.
3. Education Structure.
4. Payment Management.
5. Instructors Management.
6. Timetable and Planning.
7. Student Management.
8. Teacher Management.
9. Communication Centre.
10. Notification Control Centre.
11. Delivery Logs.
12. Virtual Classroom.
13. Lext AI.
14. Research Hub.
15. Workspace.
16. Integrations.
17. Other platform services.

Each module will receive its own backend APIs, database structures, authorization rules, and testing.

We will implement these modules incrementally rather than building everything simultaneously.

---

# 8. OUR DEVELOPMENT WORKFLOW

We will work collaboratively and incrementally.

For every development phase:

1. Explain the objective.
2. Identify the required files and components.
3. Implement the functionality.
4. Explain how to run it.
5. Test the implementation.
6. Review the results.
7. Fix any problems.
8. Confirm successful completion.
9. Move to the next phase.

We will not assume something works simply because the code has been written.

A feature is considered complete only after it has been tested successfully.

We will avoid unnecessary changes to completed frontend functionality.

We will also maintain a clear separation between authentication, authorization, business logic, and database operations.

---

# 9. FINAL PROJECT OBJECTIVE

The final objective of this first development stage is to establish a secure authorization foundation for Lesson Notify 2.0.

We want a backend that can reliably identify users, authenticate them, determine their permissions, protect institutional information, and control access to every protected feature.

This foundation must be capable of supporting the wider Lesson Notify platform as additional modules are developed.

We are not rushing to build dashboards before the security foundation is ready.

Our priority is correctness, security, reliability, and maintainability.

---

# 10. FINAL DEVELOPMENT RULE

**AUTHORIZATION FIRST.  
THOROUGH TESTING SECOND.  
DASHBOARD FUNCTIONALITY THIRD.**

We will complete the authorization system before proceeding to the remaining backend modules.

Every subsequent feature will be built on top of this foundation.