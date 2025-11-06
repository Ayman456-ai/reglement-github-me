// Système d'authentification sécurisé pour SEPSI Academy
class AuthManager {
    constructor() {
        // Détection automatique HTTP/HTTPS
        this.apiUrl = this.detectApiUrl();
        this.currentUser = null;
        this.token = null;
        this.init();
    }

    detectApiUrl() {
        // Détection intelligente du protocole et port
        const protocol = window.location.protocol;
        const hostname = window.location.hostname;
        
        if (protocol === 'https:') {
            // Si le frontend est en HTTPS, utiliser l'API HTTPS
            return `https://${hostname}:8443/api`;
        } else {
            // Si le frontend est en HTTP, utiliser l'API HTTP
            return `http://${hostname}:8080/api`;
        }
    }

    // Méthode pour tester la connectivité API et basculer si nécessaire
    async testApiConnectivity() {
        try {
            const response = await fetch(`${this.apiUrl}/health`, {
                method: 'GET',
                timeout: 5000
            });
            
            if (response.ok) {
                console.log(`✅ API connectée sur ${this.apiUrl}`);
                return true;
            }
        } catch (error) {
            console.warn(`⚠️ API non accessible sur ${this.apiUrl}:`, error.message);
            
            // Essayer l'autre protocole
            const fallbackUrl = this.apiUrl.includes('https:') 
                ? this.apiUrl.replace('https:', 'http:').replace(':8443', ':8080')
                : this.apiUrl.replace('http:', 'https:').replace(':8080', ':8443');
            
            try {
                const fallbackResponse = await fetch(`${fallbackUrl}/health`, {
                    method: 'GET',
                    timeout: 5000
                });
                
                if (fallbackResponse.ok) {
                    console.log(`🔄 Basculement vers ${fallbackUrl}`);
                    this.apiUrl = fallbackUrl;
                    return true;
                }
            } catch (fallbackError) {
                console.error('❌ Aucune API accessible:', fallbackError.message);
                this.showError('Impossible de se connecter au serveur. Vérifiez que le backend est démarré.');
                return false;
            }
        }
        return false;
    }

    init() {
        // Vérifier si l'utilisateur est déjà connecté
        this.token = sessionStorage.getItem('authToken');
        const userData = sessionStorage.getItem('userData');
        
        if (this.token && userData) {
            try {
                this.currentUser = JSON.parse(userData);
                this.updateUI();
                this.verifyToken();
            } catch (error) {
                console.error('Erreur lors de la récupération des données utilisateur:', error);
                this.logout();
            }
        }
        
        // Tester la connectivité API au démarrage
        this.testApiConnectivity();
        
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Bouton de connexion dans la navigation
        const loginBtn = document.getElementById('loginBtn');
        if (loginBtn) {
            loginBtn.addEventListener('click', (e) => {
                e.preventDefault();
                if (this.isLoggedIn()) {
                    this.showUserMenu();
                } else {
                    this.showLoginModal();
                }
            });
        }

        // Formulaires de connexion
        const loginForms = document.querySelectorAll('#loginForm, #welcomeForm');
        loginForms.forEach(form => {
            if (form) {
                form.addEventListener('submit', (e) => this.handleLogin(e));
            }
        });

        // Formulaire d'inscription
        const registerForm = document.getElementById('registerForm');
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        }

        // Bouton de déconnexion
        document.addEventListener('click', (e) => {
            if (e.target.id === 'logoutBtn' || e.target.closest('#logoutBtn')) {
                e.preventDefault();
                this.logout();
            }
        });
    }

    async handleLogin(event) {
        event.preventDefault();
        
        const form = event.target;
        const email = form.querySelector('input[type="email"]').value;
        const password = form.querySelector('input[type="password"]').value;
        const submitBtn = form.querySelector('button[type="submit"]');
        
        // Validation côté client
        if (!this.validateEmail(email)) {
            this.showError('Email invalide');
            return;
        }
        
        if (password.length < 8) {
            this.showError('Le mot de passe doit contenir au moins 8 caractères');
            return;
        }

        // Désactiver le bouton pendant la requête
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connexion...';
        submitBtn.disabled = true;

        try {
            const response = await fetch(`${this.apiUrl}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (data.success) {
                this.token = data.token;
                this.currentUser = data.user;
                
                // Sauvegarder en session (plus sécurisé que localStorage)
                sessionStorage.setItem('authToken', this.token);
                sessionStorage.setItem('userData', JSON.stringify(this.currentUser));
                
                this.updateUI();
                this.hideLoginModal();
                this.showSuccess(`Bienvenue ${this.currentUser.name} !`);
                
                // Rediriger vers le tableau de bord si disponible
                if (window.location.pathname.includes('connexion.html')) {
                    window.location.href = 'index.html';
                }
            } else {
                this.showError(data.message || 'Erreur de connexion');
            }
        } catch (error) {
            console.error('Erreur de connexion:', error);
            this.showError('Erreur de connexion. Vérifiez votre connexion internet.');
        } finally {
            // Réactiver le bouton
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
        }
    }

    async handleRegister(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const data = Object.fromEntries(formData);
        
        // Validation
        if (!this.validateEmail(data.email)) {
            this.showError('Email invalide');
            return;
        }
        
        if (data.password.length < 8) {
            this.showError('Le mot de passe doit contenir au moins 8 caractères');
            return;
        }
        
        if (data.password !== data.confirmPassword) {
            this.showError('Les mots de passe ne correspondent pas');
            return;
        }

        const submitBtn = form.querySelector('button[type="submit"]');
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Inscription...';
        submitBtn.disabled = true;

        try {
            const response = await fetch(`${this.apiUrl}/auth/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    email: data.email,
                    password: data.password,
                    name: data.name,
                    role: data.role || 'USER'
                })
            });

            const result = await response.json();

            if (result.success) {
                this.token = result.token;
                this.currentUser = result.user;
                
                sessionStorage.setItem('authToken', this.token);
                sessionStorage.setItem('userData', JSON.stringify(this.currentUser));
                
                this.updateUI();
                this.showSuccess(`Inscription réussie ! Bienvenue ${this.currentUser.name} !`);
                
                // Rediriger vers l'accueil
                setTimeout(() => {
                    window.location.href = 'index.html';
                }, 2000);
            } else {
                this.showError(result.message || 'Erreur lors de l\'inscription');
            }
        } catch (error) {
            console.error('Erreur d\'inscription:', error);
            this.showError('Erreur lors de l\'inscription. Vérifiez votre connexion internet.');
        } finally {
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
        }
    }

    async verifyToken() {
        if (!this.token) return false;

        try {
            const response = await fetch(`${this.apiUrl}/auth/profile`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                },
                credentials: 'include'
            });

            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    this.currentUser = data.user;
                    sessionStorage.setItem('userData', JSON.stringify(this.currentUser));
                    return true;
                }
            }
            
            // Token invalide
            this.logout();
            return false;
        } catch (error) {
            console.error('Erreur de vérification du token:', error);
            this.logout();
            return false;
        }
    }

    logout() {
        this.token = null;
        this.currentUser = null;
        
        // Nettoyer le stockage
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        
        // Appeler l'API de déconnexion
        fetch(`${this.apiUrl}/auth/logout`, {
            method: 'POST',
            credentials: 'include'
        }).catch(error => console.error('Erreur de déconnexion:', error));
        
        this.updateUI();
        this.showSuccess('Déconnexion réussie');
        
        // Rediriger si nécessaire
        if (window.location.pathname.includes('dashboard') || 
            window.location.pathname.includes('profile')) {
            window.location.href = 'index.html';
        }
    }

    updateUI() {
        const loginBtn = document.getElementById('loginBtn');
        const userMenu = document.getElementById('userMenu');
        
        if (this.isLoggedIn()) {
            // Utilisateur connecté
            if (loginBtn) {
                loginBtn.innerHTML = `
                    <i class="fas fa-user-circle"></i> ${this.currentUser.name}
                    <i class="fas fa-chevron-down" style="margin-left: 5px; font-size: 0.8em;"></i>
                `;
                loginBtn.classList.add('logged-in');
            }
            
            // Créer le menu utilisateur s'il n'existe pas
            this.createUserMenu();
            
            // Afficher les éléments réservés aux utilisateurs connectés
            document.querySelectorAll('.auth-required').forEach(el => {
                el.style.display = 'block';
            });
            
            document.querySelectorAll('.guest-only').forEach(el => {
                el.style.display = 'none';
            });
        } else {
            // Utilisateur non connecté
            if (loginBtn) {
                loginBtn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Connexion';
                loginBtn.classList.remove('logged-in');
            }
            
            // Supprimer le menu utilisateur
            const existingMenu = document.getElementById('userDropdownMenu');
            if (existingMenu) {
                existingMenu.remove();
            }
            
            // Masquer les éléments réservés aux utilisateurs connectés
            document.querySelectorAll('.auth-required').forEach(el => {
                el.style.display = 'none';
            });
            
            document.querySelectorAll('.guest-only').forEach(el => {
                el.style.display = 'block';
            });
        }
    }

    createUserMenu() {
        // Supprimer le menu existant
        const existingMenu = document.getElementById('userDropdownMenu');
        if (existingMenu) {
            existingMenu.remove();
        }

        // Créer le nouveau menu
        const menu = document.createElement('div');
        menu.id = 'userDropdownMenu';
        menu.className = 'user-dropdown-menu';
        menu.innerHTML = `
            <div class="user-info">
                <div class="user-avatar">
                    <i class="fas fa-user-circle"></i>
                </div>
                <div class="user-details">
                    <div class="user-name">${this.currentUser.name}</div>
                    <div class="user-email">${this.currentUser.email}</div>
                    <div class="user-role">${this.getRoleLabel(this.currentUser.role)}</div>
                </div>
            </div>
            <div class="menu-divider"></div>
            <a href="#" class="menu-item" onclick="authManager.showProfile()">
                <i class="fas fa-user"></i> Mon profil
            </a>
            <a href="#" class="menu-item" onclick="authManager.showSettings()">
                <i class="fas fa-cog"></i> Paramètres
            </a>
            ${this.currentUser.role === 'ADMIN' ? `
                <a href="#" class="menu-item" onclick="authManager.showAdmin()">
                    <i class="fas fa-shield-alt"></i> Administration
                </a>
            ` : ''}
            <div class="menu-divider"></div>
            <a href="#" class="menu-item logout-item" id="logoutBtn">
                <i class="fas fa-sign-out-alt"></i> Déconnexion
            </a>
        `;

        // Ajouter les styles CSS
        if (!document.getElementById('userMenuStyles')) {
            const styles = document.createElement('style');
            styles.id = 'userMenuStyles';
            styles.textContent = `
                .user-dropdown-menu {
                    position: absolute;
                    top: 100%;
                    right: 0;
                    background: white;
                    border-radius: 10px;
                    box-shadow: 0 10px 30px rgba(0,0,0,0.2);
                    min-width: 280px;
                    z-index: 1000;
                    opacity: 0;
                    visibility: hidden;
                    transform: translateY(-10px);
                    transition: all 0.3s ease;
                    border: 1px solid #e0e0e0;
                }
                
                .user-dropdown-menu.show {
                    opacity: 1;
                    visibility: visible;
                    transform: translateY(0);
                }
                
                .user-info {
                    padding: 20px;
                    display: flex;
                    align-items: center;
                    gap: 15px;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    border-radius: 10px 10px 0 0;
                }
                
                .user-avatar i {
                    font-size: 2.5rem;
                    color: white;
                }
                
                .user-name {
                    font-weight: bold;
                    font-size: 1.1rem;
                    margin-bottom: 2px;
                }
                
                .user-email {
                    font-size: 0.9rem;
                    opacity: 0.9;
                    margin-bottom: 2px;
                }
                
                .user-role {
                    font-size: 0.8rem;
                    background: rgba(255,255,255,0.2);
                    padding: 2px 8px;
                    border-radius: 12px;
                    display: inline-block;
                }
                
                .menu-divider {
                    height: 1px;
                    background: #e0e0e0;
                    margin: 0;
                }
                
                .menu-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px 20px;
                    color: #333;
                    text-decoration: none;
                    transition: all 0.3s ease;
                    font-size: 0.95rem;
                }
                
                .menu-item:hover {
                    background: #f5f5f5;
                    color: #3b82f6;
                }
                
                .menu-item i {
                    width: 16px;
                    text-align: center;
                }
                
                .logout-item {
                    color: #ef4444;
                }
                
                .logout-item:hover {
                    background: #fef2f2;
                    color: #dc2626;
                }
                
                .logged-in {
                    position: relative;
                }
            `;
            document.head.appendChild(styles);
        }

        // Ajouter le menu au DOM
        const loginBtn = document.getElementById('loginBtn');
        if (loginBtn) {
            loginBtn.parentNode.style.position = 'relative';
            loginBtn.parentNode.appendChild(menu);
        }
    }

    showUserMenu() {
        const menu = document.getElementById('userDropdownMenu');
        if (menu) {
            menu.classList.toggle('show');
            
            // Fermer le menu en cliquant ailleurs
            document.addEventListener('click', (e) => {
                if (!e.target.closest('#loginBtn') && !e.target.closest('#userDropdownMenu')) {
                    menu.classList.remove('show');
                }
            }, { once: true });
        }
    }

    showLoginModal() {
        // Afficher le modal de connexion existant ou rediriger
        const modal = document.getElementById('welcomeModal');
        if (modal) {
            modal.classList.add('show');
        } else {
            window.location.href = 'connexion.html';
        }
    }

    hideLoginModal() {
        const modal = document.getElementById('welcomeModal');
        if (modal) {
            modal.classList.remove('show');
        }
    }

    showProfile() {
        alert('Fonctionnalité de profil en cours de développement');
    }

    showSettings() {
        alert('Fonctionnalité de paramètres en cours de développement');
    }

    showAdmin() {
        alert('Panel d\'administration en cours de développement');
    }

    isLoggedIn() {
        return this.token && this.currentUser;
    }

    getAuthHeaders() {
        return {
            'Authorization': `Bearer ${this.token}`,
            'Content-Type': 'application/json'
        };
    }

    getRoleLabel(role) {
        const roles = {
            'USER': 'Utilisateur',
            'INSTRUCTOR': 'Instructeur',
            'ADMIN': 'Administrateur'
        };
        return roles[role] || role;
    }

    validateEmail(email) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return re.test(email);
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    showSuccess(message) {
        this.showNotification(message, 'success');
    }

    showNotification(message, type = 'info') {
        // Créer la notification
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <div class="notification-content">
                <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
                <span>${message}</span>
            </div>
            <button class="notification-close" onclick="this.parentElement.remove()">
                <i class="fas fa-times"></i>
            </button>
        `;

        // Ajouter les styles si nécessaire
        if (!document.getElementById('notificationStyles')) {
            const styles = document.createElement('style');
            styles.id = 'notificationStyles';
            styles.textContent = `
                .notification {
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    background: white;
                    border-radius: 8px;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
                    padding: 16px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    min-width: 300px;
                    z-index: 10001;
                    animation: slideIn 0.3s ease;
                }
                
                .notification-success {
                    border-left: 4px solid #10b981;
                }
                
                .notification-error {
                    border-left: 4px solid #ef4444;
                }
                
                .notification-info {
                    border-left: 4px solid #3b82f6;
                }
                
                .notification-content {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }
                
                .notification-success .notification-content i {
                    color: #10b981;
                }
                
                .notification-error .notification-content i {
                    color: #ef4444;
                }
                
                .notification-info .notification-content i {
                    color: #3b82f6;
                }
                
                .notification-close {
                    background: none;
                    border: none;
                    color: #999;
                    cursor: pointer;
                    padding: 4px;
                    border-radius: 4px;
                    transition: all 0.3s ease;
                }
                
                .notification-close:hover {
                    background: #f5f5f5;
                    color: #666;
                }
                
                @keyframes slideIn {
                    from {
                        transform: translateX(100%);
                        opacity: 0;
                    }
                    to {
                        transform: translateX(0);
                        opacity: 1;
                    }
                }
            `;
            document.head.appendChild(styles);
        }

        document.body.appendChild(notification);

        // Supprimer automatiquement après 5 secondes
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 5000);
    }
}

// Initialiser le gestionnaire d'authentification
const authManager = new AuthManager();
