/*
// Definition for a Node.
class Node {
public:
    int val;
    Node* next;
    Node* random;

    Node(int _val) {
        val = _val;
        next = NULL;
        random = NULL;
    }
};
*/

class Solution {
public:
    Node* copyRandomList(Node* head) {
        if (head == nullptr) {
            return nullptr;
        }

        // 1. 交织插入新节点：A -> A' -> B -> B' -> ...
        for (Node* cur = head; cur != nullptr;) {
            Node* nextOrig = cur->next;
            Node* copy = new Node(cur->val);
            cur->next = copy;
            copy->next = nextOrig;
            cur = nextOrig;
        }

        // 2. 绑定克隆节点的 random 指针
        for (Node* cur = head; cur != nullptr; cur = cur->next->next) {
            if (cur->random != nullptr) {
                cur->next->random = cur->random->next;
            }
        }

        // 3. 拆分新旧链表，并恢复原链表结构
        Node* newHead = head->next;
        for (Node* cur = head; cur != nullptr;) {
            Node* copy = cur->next;
            Node* nextOrig = copy->next;
            cur->next = nextOrig;
            copy->next = (nextOrig != nullptr) ? nextOrig->next : nullptr;
            cur = nextOrig;
        }

        return newHead;
    }
};
