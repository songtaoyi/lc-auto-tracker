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
        unordered_map<Node*, Node*> nodeMap;
        nodeMap[nullptr] = nullptr;
        Node dummy(0);
        Node* itr = &dummy;
        Node* origin = head;
        while (origin != nullptr) {
            itr->next = new Node(origin->val);
            nodeMap[origin] = itr->next;
            itr = itr->next;
            origin = origin->next;
        }

        origin = head;
        itr = dummy.next;

        while (origin != nullptr) {
            itr -> random = nodeMap[origin->random];
            itr = itr-> next;
            origin = origin->next;
        }
        return dummy.next;
    }
}
;