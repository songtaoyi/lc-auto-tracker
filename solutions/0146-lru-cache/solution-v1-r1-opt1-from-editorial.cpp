struct Node {
    Node* prev;
    Node* next;
    int val;
    int key;
    Node(int k = 0, int v = 0) : key(k), val(v), prev(nullptr), next(nullptr) {}
};
class LRUCache {
public:
    LRUCache(int capacity) {
        this->capacity = capacity;
        head = new Node();
        tail = new Node();
        head->next = tail;
        tail->prev = head;
    }
    ~LRUCache() {
        Node* curr = head;
        while (curr != nullptr) {
            Node* temp = curr->next;
            delete curr;
            curr = temp;
        }
        head = nullptr;
        tail = nullptr;
    }

    int get(int key) {
        auto it = hashMap.find(key);
        if (it == hashMap.end()) {
            return -1;
        }
        Node* node = it->second;
        moveToTail(node);
        return node->val;
    }

    void put(int key, int value) {
        if (hashMap.count(key)) {
            Node* node = hashMap[key];
            node->val = value;
            moveToTail(node);
            return;
        }

        // else if (size < capacity){
        //     ++size;
        //     tail->next = new Node(key,value);
        //     tail->next->prev = tail->prev;
        //     tail->next->next = tail;
        //     tail->prev->next = tail->next;
        //     tail -> prev = tail->next;
        //     tail = tail->next ->next;
        //     tail-> next = nullptr;
        //     hashMap[key] = tail->prev;
        // }

        Node* node = nullptr;
        if (hashMap.size() < capacity) {
            node = new Node(key, value);
        } else {
            node = head->next;
            unlink(node);
            hashMap.erase(node->key);
            node->key = key;
            node->val = value;
        }
        insertBeforeTail(node);
        hashMap[key] = node;

    }

private:
    unordered_map<int, Node*> hashMap;
    int capacity;
    Node* head;
    Node* tail;
    void unlink(Node* node) {
        node->prev->next = node->next;
        node->next->prev = node->prev;
    }

    void insertBeforeTail(Node* node) {
        node->prev = tail->prev;
        node->next = tail;
        tail->prev->next = node;
        tail->prev = node;
    }

    void moveToTail(Node* node) {
        if (node->next == tail) {
            return;
        }
        unlink(node);
        insertBeforeTail(node);
    }


};

/**
 * Your LRUCache object will be instantiated and called as such:
 * LRUCache* obj = new LRUCache(capacity);
 * int param_1 = obj->get(key);
 * obj->put(key,value);
 */